export const VERIFIED_WRITE_TIMEOUT_MS = 20_000;

export const SLOW_SAVE_PENDING_MESSAGE =
  "Saving is slow — kept safely on this phone and will sync / ቀርፋፋ ነው — በስልኩ ላይ ተይዟል፣ ሲችል ይላካል";

export const NOT_SIGNED_IN_MESSAGE = "Not signed in / አልገቡም";

export interface VerifiedWriteResult {
  synced: boolean;
  queued: boolean;
  verifiedAt?: string;
  error?: string;
  errorCode?: string;
}

export interface ServerDocSnapshotLike {
  exists: () => boolean;
  data: () => Record<string, any> | undefined;
}

export interface ExecuteVerifiedWriteParams {
  collectionName: string;
  id: string;
  payload: Record<string, any>;
  hasCurrentUser: boolean;
  timeoutMs?: number;
  writeFn: () => Promise<void>;
  readBackFn: () => Promise<ServerDocSnapshotLike>;
  onQueue: (reason: string, errorCode?: string) => Promise<void> | void;
}

export function buildFirebaseConsolePanelsUrl(
  projectId: string,
  firestoreDatabaseId?: string,
  collectionPath: string = "formworkPanels"
): string {
  const cleanProject = String(projectId || "").trim();
  const rawDb = String(firestoreDatabaseId || "").trim();
  const consoleDbSegment =
    !rawDb || rawDb === "(default)" || rawDb === "-default-"
      ? "-default-"
      : encodeURIComponent(rawDb);
  const encodedCollection = encodeURIComponent(collectionPath.replace(/^\/+/, ""));
  return `https://console.firebase.google.com/project/${encodeURIComponent(cleanProject)}/firestore/databases/${consoleDbSegment}/data/~2F${encodedCollection}`;
}

function compareWrittenDoc(
  collectionName: string,
  expected: Record<string, any>,
  actual: Record<string, any>
): string | null {
  const norm = (val: unknown) => String(val ?? "").trim();
  const normUpper = (val: unknown) => norm(val).toUpperCase();

  if (collectionName === "formworkPanels") {
    if (norm(actual.id) !== norm(expected.id)) {
      return `Server mismatch on id (expected "${norm(expected.id)}", got "${norm(actual.id)}")`;
    }
    if (normUpper(actual.serialNumber) !== normUpper(expected.serialNumber)) {
      return `Server mismatch on serialNumber (expected "${normUpper(expected.serialNumber)}", got "${normUpper(actual.serialNumber)}")`;
    }
    if (norm(actual.location) !== norm(expected.location)) {
      return `Server mismatch on location (expected "${norm(expected.location)}", got "${norm(actual.location)}")`;
    }
  } else if (collectionName === "panelMovementLogs") {
    if (norm(actual.id) !== norm(expected.id)) {
      return `Server mismatch on movement log id (expected "${norm(expected.id)}", got "${norm(actual.id)}")`;
    }
    if (expected.panelId && norm(actual.panelId) !== norm(expected.panelId)) {
      return `Server mismatch on movement log panelId (expected "${norm(expected.panelId)}", got "${norm(actual.panelId)}")`;
    }
    if (expected.toLocation && norm(actual.toLocation) !== norm(expected.toLocation)) {
      return `Server mismatch on movement log toLocation (expected "${norm(expected.toLocation)}", got "${norm(actual.toLocation)}")`;
    }
  }
  return null;
}

class WriteTimeoutError extends Error {
  constructor() {
    super(SLOW_SAVE_PENDING_MESSAGE);
    this.name = "WriteTimeoutError";
  }
}

export async function executeVerifiedWrite(
  params: ExecuteVerifiedWriteParams
): Promise<VerifiedWriteResult> {
  const {
    collectionName,
    payload,
    hasCurrentUser,
    timeoutMs = VERIFIED_WRITE_TIMEOUT_MS,
    writeFn,
    readBackFn,
    onQueue,
  } = params;

  // 1. Refuse write if user is not signed in — queue locally instead
  if (!hasCurrentUser) {
    await onQueue(NOT_SIGNED_IN_MESSAGE, "not-signed-in");
    return {
      synced: false,
      queued: true,
      errorCode: "not-signed-in",
      error: NOT_SIGNED_IN_MESSAGE,
    };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new WriteTimeoutError()), timeoutMs);
  });

  try {
    const verificationResult = await Promise.race<VerifiedWriteResult>([
      (async () => {
        await writeFn();
        const serverSnap = await readBackFn();
        if (!serverSnap || !serverSnap.exists()) {
          const reason = `Server read-back did not find ${collectionName}/${params.id}`;
          return {
            synced: false,
            queued: true,
            errorCode: "verify-missing",
            error: reason,
          };
        }
        const serverData = serverSnap.data() || {};
        const mismatch = compareWrittenDoc(collectionName, payload, {
          ...serverData,
          id: serverData.id ?? params.id,
        });
        if (mismatch) {
          return {
            synced: false,
            queued: true,
            errorCode: "verify-mismatch",
            error: mismatch,
          };
        }
        return {
          synced: true,
          queued: false,
          verifiedAt: new Date().toISOString(),
        };
      })(),
      timeoutPromise,
    ]);

    if (!verificationResult.synced) {
      await onQueue(
        verificationResult.error || "Server verification failed",
        verificationResult.errorCode
      );
    }
    return verificationResult;
  } catch (err: any) {
    if (err instanceof WriteTimeoutError || err?.name === "WriteTimeoutError") {
      await onQueue(SLOW_SAVE_PENDING_MESSAGE, "timeout");
      return {
        synced: false,
        queued: true,
        errorCode: "timeout",
        error: SLOW_SAVE_PENDING_MESSAGE,
      };
    }

    const errorCode = String(err?.code || "");
    const errorMessage = String(err?.message || "Failed to write to database");
    const isPermissionDenied =
      errorCode === "permission-denied" ||
      errorMessage.includes("PERMISSION_DENIED");

    if (isPermissionDenied) {
      return {
        synced: false,
        queued: false,
        errorCode: errorCode || "permission-denied",
        error: errorMessage,
      };
    }

    await onQueue(errorMessage, errorCode || undefined);
    return {
      synced: false,
      queued: true,
      errorCode: errorCode || undefined,
      error: errorMessage,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface BatchVerificationResult<T = Record<string, any>> {
  total: number;
  foundIds: string[];
  missingIds: string[];
  foundDocs: T[];
  errors: Record<string, string>;
}

export async function verifyBatchOnServer<T = Record<string, any>>(
  panelIds: string[],
  fetchFromServerFn: (id: string) => Promise<ServerDocSnapshotLike>
): Promise<BatchVerificationResult<T>> {
  const uniqueIds = Array.from(
    new Set(panelIds.map((id) => String(id || "").trim()).filter(Boolean))
  );
  const foundIds: string[] = [];
  const missingIds: string[] = [];
  const foundDocs: T[] = [];
  const errors: Record<string, string> = {};

  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const snap = await fetchFromServerFn(id);
        if (snap && snap.exists()) {
          const data = (snap.data() || {}) as any;
          foundIds.push(id);
          foundDocs.push({ ...data, id: data.id || id } as T);
        } else {
          missingIds.push(id);
        }
      } catch (err: any) {
        missingIds.push(id);
        errors[id] = String(err?.message || "Server read failed");
      }
    })
  );

  return {
    total: uniqueIds.length,
    foundIds,
    missingIds,
    foundDocs,
    errors,
  };
}
