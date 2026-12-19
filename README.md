# Digital Construction ERP System — ሙሉ የስርዓት ሰነድ (Documentation)

**Digital Construction ERP System** ለአሉሚኒየም ፎርምወርክ (Aluminum Formwork) ግንባታ ፕሮጀክቶች የተዘጋጀ ሁለት-ቋንቋ (አማርኛ / English) የግንባታ አስተዳደር (ERP) መድረክ ነው። ስርዓቱ የሰው ኃይል (HRM & Biometric)፣ የፋይናንስና የደመወዝ ቁጥጥር፣ የመጋዘንና ሳይት ስቶር፣ የግዢ አስተዳደር (Procurement)፣ የካድ/ምህንድስና ሰነዶች፣ እንዲሁም እስከ **1,000,000+** ፓነሎችን መያዝ የሚችል የአሉሚኒየም ፎርምወርክ እና QR/Barcode መመዝገቢያ ስርዓትን በአንድ ላይ ያጠቃልላል።

---

## 1. የቴክኖሎጂ መዋቅር (Tech Stack & Architecture)

| ክፍል (Layer) | ቴክኖሎጂ (Technology) |
| :--- | :--- |
| **Frontend** | React 19, TypeScript (~5.8), Vite 6, Tailwind CSS 4, Lucide Icons, Motion, Recharts |
| **Backend Server** | Node.js + Express (`server.ts`, Port `3000`) with Vite SSR/Dev middleware & `esbuild` production bundle |
| **Database & Auth** | Google Firebase (Firestore, Firebase Authentication, Firebase Storage, Firebase Admin SDK) |
| **QR & Hardware Scanning** | `html5-qrcode` (Camera + Photo scan fallback), `qrcode` / `qrcode.react` (A4 label print), Custom HID Keyboard-Wedge Hook (`useHardwareScanner`) |
| **AI Services** | Google Gemini API (`@google/genai`) server-side proxy endpoints (`/api/ai/*`, `/api/finance/ai-analysis`) |
| **PWA & Offline Sync** | `vite-plugin-pwa`, Local Cache & Durable Outbox Engine (`OfflineCacheAndOutboxEngine` in `src/services/db.ts`), `ovid_pending_panel_scans` queue |
| **Testing** | Vitest 4 + Testing Library (`vitest run`) |

---

## 2. ዋና ዋና ሞጁሎች (Core Modules)

1. **ዳሽቦርድ እና ክትትል (Role-Based Dashboards)**
   - በተጠቃሚው የስራ ድርሻ መሰረት (Executive, HR, Finance, Site Engineering, Timekeeping, Field Lead, Field Worker, Warehouse, Gate Security, Procurement, System) ተለይተው የሚቀርቡ KPIs እና ፈጣን ማስፈንጠሪያዎች (`src/config/roleDashboards.ts`).
2. **የአሉሚኒየም ፎርምወርክ አስተዳደር እና 1,000,000+ ዳታቤዝ (`src/components/FormworkManagement.tsx`)**
   - **Panel Master Database (2,000+ specs)** እና **Accessories Master Library**
   - **Panel Database (እስከ 1,000,000+ ፓነሎች)**፦ በሰርቨር-ሳይድ ገጽ-በ-ገጽ መጫኛ (`queryFormworkPanelsPage`)፣ `getCountFromServer` ቀጥታ ቆጠራ፣ በኢንዴክስ የተደገፈ ፍለጋ (`findFormworkPanelBySerialOrId`) እና ባች QR መለያ ህትመት (`BatchQrLabelsModal`)።
   - **QR Code Scanner & Hardware HID Mode**፦ በስልክ ካሜራ (Continuous / Single scan)፣ ከፎቶ (`Scan from photo`) እና በUSB/Bluetooth/DataWedge ሃርድዌር ስካነር (`src/hooks/useHardwareScanner.ts`) ፓነሎችን በቀጥታ የመመዝገብ እና የመፈለግ ችሎታ።
   - **Service Life & Casting Cycles (`panelLifeService.ts`, `floorCycleService.ts`)**፦ የፓነሎችን የአገልግሎት ዑደት፣ የመፍታት (Strip +1) መጠን እና የቀሪ ዕድሜ ማንቂያዎችን ይከታተላል።
   - **Damage, Repair, Missing Panel Hub & Bundle Optimizer**፦ ብልሽት፣ ጥገና፣ የጠፉ ፓነሎች ማንቂያ እና ለግድግዳ/ጣሪያ ግንባታ የጥቅል ማመቻቻ።
3. **የፓነል ዱካ መከታተያ (`PanelTraceabilityModule.tsx`)**
   - ከማምረቻ እስከ ሳይት፣ መጋዘን፣ ጽዳት፣ ፍተሻ እና ዝውውር ድረስ የእያንዳንዱን ፓነል ታሪክ እና ኦዲት መዝገብ ይይዛል።
4. **መጋዘን፣ ሳይት ስቶር እና ዕለታዊ ሪፖርቶች (`warehouseSiteStore`, `storeOwnerApp`, `siteStoreMovement`)**
   - GRV መቀበያ፣ የዕለት ወጪ (Issued)፣ ተመላሽ (Returned)፣ የጠፋ/የተበላሸ እና የቀኑ መዝጊያ ክምችት (`Opening + Received - Issued + Returned - Lost - Damaged` ወዘተ)፣ የበር ፍተሻ (Gate Passes) እና ትራንስፖርት ክትትል።
5. **የሰው ኃይል እና ባዮሜትሪክ መገኘት (`hrmEnterprise`, `attendance`, `biometricKiosk`, `hrmBiometricMapping`)**
   - የZKTeco ADMS / Connector መገኘት መቀበያ (`/iclock/cdata`, `/api/biometric/connector/ingest`)፣ የሰራተኞች መገለጫ፣ የዕለት መገኘት/ትርፍ ሰዓት፣ የቅጥር ጥያቄዎች እና ደመወዝ።
6. **ፋይናንስ እና ግዢ (`financeErp`, `procurementWorkflow`, `enterpriseErp`)**
   - General Ledger (GL)፣ Chart of Accounts፣ Bank Reconciliation፣ Petty Cash፣ Tax Compliance፣ Budget Control፣ እና ባለብዙ ደረጃ የግዢ ፍሰት (Requisition → Quotation → Committee Evaluation → Director Budget Approval → PO Execution)።
7. **ምህንድስና፣ ካድ እና ሰነዶች (`cadDrawing`, `siteLayout`, `projectDocs`, `surveying`, `aiInspection`)**
   - የCAD ንድፎች፣ የሳይት አቀማመጥ፣ የቅየሳ መሳሪያዎች እና የAI ፎቶ/ካድ ግምገማ።

---

## 3. የተጠቃሚ ድርሻዎች እና ፈቃዶች (Roles & RBAC Matrix)

ስርዓቱ **33 የስራ ድርሻዎችን** (`UserRole` in `src/types.ts`) እና ጥብቅ ባለ-ድርሻ መቆጣጠሪያ (`src/config/navigationAccess.ts` እና `firestore.rules`) ይጠቀማል። ከነዚህ ውስጥ ዋና ዋናዎቹ፦

| ድርሻ (Role) | ዋና ተግባር እና መዳረሻ (Primary Access) |
| :--- | :--- |
| **Super Admin / Head Office** | ሙሉ የስርዓት አስተዳደር (ከ`financeErp` በስተቀር)፣ የተጠቃሚ ሚና ማፅደቂያ እና የፎርምወርክ ቁጥጥር |
| **Director / Project Manager / Operation Manager** | የአመራር ዳሽቦርድ፣ የበጀትና ቅጥር ማፅደቂያ፣ የፕሮጀክት ክትትል |
| **Warehouse Manager** | የማዕከላዊ መጋዘን እና የፎርምወርክ ሙሉ አስተዳደር፣ ዝውውር እና ፓነል ምዝገባ |
| **QR Code Scanner** (`QS`) | የሳይት QR/Barcode ስካን ኦፕሬተር — ሲገባ በቀጥታ ወደ ፓነል መመዝገቢያ/ስካነር (`formworkManagement` / `panelTraceability`) ይወሰዳል (`create`/`update` ብቻ፣ `delete` አይችልም) |
| **Store Manager / Site Manager / Gate Security** | የሳይት ስቶር ክምችት፣ ዕለታዊ ፍጆታ፣ GRV/Dispatch እና የበር መውጫ/መግቢያ ማረጋገጫ |
| **Finance Manager / Accountant / Auditor** | `financeErp` (Finance Manager, Director, Office Manager በጥብቅ)፣ ሂሳብ መዝገብ እና ኦዲት |
| **HR Manager / HR / Time Keeper** | HRM፣ ባዮሜትሪክ መሳሪያ ማገናኛ (`hrmBiometricMapping`) እና የዕለት መገኘት ቁጥጥር |
| **Site Engineer / Supervisor / Surveyor / HSE** | የሳይት ስራ ሂደት፣ ዞኖች፣ ጥራትና ደህንነት፣ ቅየሳ እና CAD ሰነዶች |

---

## 4. የQR Code Scanner አጠቃቀም መመሪያ (Field Scanning Guide)

### ሀ. ፓነልን በስካን ለመመዝገብ (QR-First Registration)
1. በ **Formwork Management → Panel Database** ውስጥ **«Scan & Register / ስካን አድርገህ መዝግብ»** ይጫኑ።
2. በእጅ የሚሞላው **3 የቦታ መረጃዎች ብቻ** ናቸው፦
   - **Project Name (የፕሮጀክቱ ስም)**
   - **Building (ህንፃ)**
   - **Zone (ዞን)**
3. የፓነሉ **ስም፣ አይነት (Wall/Slab/Beam/Corner...)፣ መጠን፣ ክብደት እና ሲሪያል ቁጥር** በራስ-ሰር ከQR ኮዱ (`JSON`፣ `key=value` / `pipe-delimited`፣ Master Catalog URL `/qr/panel/AFP-MST-...` ወይም `IWP-600x2400-001`) ይነበባሉ።
4. **ተደጋጋሚ መዝገብ መከላከያ (Duplicate Check)**፦ ከመመዝገቡ በፊት በአካባቢ ማህደር እና በFirestore 1,000,000+ ዳታቤዝ ውስጥ ሲሪያል/ID መኖሩን ያረጋግጣል፤ ቀድሞ ካለ ሳይደግም `"Already registered"` ብሎ ይዘለዋል።
5. **ከመስመር ውጭ (Offline Sync)**፦ ኢንተርኔት ከጠፋ የተቃኙ ፓነሎች በ `ovid_pending_panel_scans` (`localStorage`) ተይዘው ኢንተርኔት ሲመለስ በራስ-ሰር ወደ Firestore ይላካሉ።

### ለ. የካሜራ እና ሃርድዌር ስካነር አማራጮች
- **በስልክ ካሜራ (Continuous Batch Mode)**፦ በተከታታይ ሲቃኝ 1.2 ሰከንድ ዕረፍት (anti-duplicate cooldown)፣ ንዝረት እና ድምጽ ይሰጣል።
  - *ማሳሰቢያ*፦ በPreview iframe ውስጥ ካሜራ ከታገደ **«በአዲስ ታብ ክፈት / Open in new tab»** ወይም **«ከፎቶ ቃኝ / Scan from photo»** ይጠቀሙ።
- **በUSB / Bluetooth HID / Android DataWedge ስካነር**፦ **«Scanner mode / ስካነር ሁነታ»** ን ያብሩ (terminator ወደ `Enter` ወይም `Tab` ያስተካክሉ)፤ ስካነሩ ከ50ms ባነሰ ፍጥነት ኮዱን አስገብቶ `Enter` ሲልክ በራስ-ሰር ይመዘግባል።

---

## 5. የ1,000,000+ ፓነል ዳታቤዝ አርክቴክቸር (`src/services/db.ts`)

1. **Bounded Real-Time Sync**፦ `subscribeFormworkPanels` እና `subscribePanelMovementLogs` በመግቢያ ወቅት የቅርብ `100` መዝገቦችን ብቻ ያዳምጣሉ (`MAX_FORMWORK_REALTIME_LIMIT = 100`) — 1,000,000 ዶክመንቶችን በአንድ ጊዜ አያወርዱም።
2. **Server-Side Cursor Pagination (`queryFormworkPanelsPage`)**፦ `orderBy("createdAt", "desc")`, `startAfter(cursor)`, `limit(pageSize + 1)` በመጠቀም ገጽ በገጽ (50 / 100 / 200) ይጭናል።
3. **Server-Side Aggregate Counts (`getFormworkPanelCounts`)**፦ የዳሽቦርድ ጠቅላላ፣ ንቁ፣ ስራ ላይ ያሉ፣ የተበላሹ፣ በጥገና ላይ ያሉ እና የጠፉ ፓነሎች ቁጥር በFirestore `getCountFromServer` ይሰላል።
4. **Indexed Search & Duplicate Lookup (`findFormworkPanelBySerialOrId`)**፦ በቀጥታ Document ID (`getDoc`) እና በ`serialNumber` ኢንዴክስ በ1–2 ንባቦች ከ1,000,000 ውስጥ ያገኛል።
5. **Collision-Safe ID Generation (`generateCollisionSafePanelId`)**፦ `AFP-<timestamp36>-<serialHint><seq><rand>` በመጠቀም በአንድ ጊዜ የሚሰሩ ብዙ ስካነሮች ID እንዳይጋጭ ያደርጋል።
6. **Bounded Offline Cache (`MAX_OFFLINE_CACHE_ITEMS = 500`)**፦ የብራውዘር `localStorage` እንዳይሞላ (`QuotaExceededError`) ከ500 በላይ የሆኑ ድርድሮችን ይገድባል።

---

## 6. የሰርቨር API መስመሮች (`server.ts` & `src/server/*`)

- **Health & Security**:
  - `GET /api/health`
  - `GET /api/security/mfa/status`, `POST /api/security/mfa/enroll`, `POST /api/security/mfa/verify` (TOTP MFA — በነባሪ `MFA_ENFORCED=false`)
- **AI Analytics (Gemini Server Proxy)**:
  - `POST /api/ai/predict`
  - `POST /api/finance/ai-analysis`
  - `POST /api/ai/predict-safety`
  - `POST /api/ai/analyze-cad`
- **Biometric ZKTeco / Connector**:
  - `GET /iclock/cdata`, `POST /iclock/cdata`, `GET /iclock/getrequest`, `POST /iclock/devicecmd`
  - `POST /api/biometric/connector/ingest`
- **Warehouse & Site Store**:
  - `/api/warehouse/plans`, `/api/warehouse/requests`, `/api/warehouse/grv`, `/api/warehouse/dispatch`, `/api/warehouse/transfers/receive`, `/api/warehouse/returns`, `/api/warehouse/gate-passes/:id/verify`, `/api/warehouse/central/formwork`, `/api/warehouse/site-store/operations`
- **Procurement**:
  - `GET /api/procurement/snapshot`, `POST /api/procurement/requests`, `.../submit`, `.../quotations`, `.../evaluate`, `.../director-budget`, `.../authorize-po`, `.../execute`

---

## 7. አካባቢ ተለዋዋጮች እና ማስጀመሪያ (Setup, Commands & Deployment)

### ቅድመ-ሁኔታዎች (`.env.example`)
- `GEMINI_API_KEY` (server-side Gemini AI)
- `APP_URL`, `PORT=3000`, `NODE_ENV=production`
- `ENCRYPTION_SECRET_KEY` (optional, 32-byte hex or base64 for MFA encryption)
- `VITE_FIREBASE_*` & `FIREBASE_PROJECT_ID` / `firebase-applet-config.json`
- `MFA_ENFORCED=false` / `VITE_MFA_ENFORCED=false` (በነባሪ ጠፍቷል)

### ትዕዛዞች (NPM Scripts)
```bash
npm install          # ፓኬጆችን ለመጫን
npm run dev          # Development server (Express + Vite on port 3000)
npm run lint         # TypeScript type-check (tsc --noEmit)
npm test             # Vitest ሙከራዎችን (unit/integration tests) ለማስኬድ
npm run build        # Production client + server.cjs build
npm start            # የተገነባውን አፕ ለማስጀመር (node dist/server.cjs)
```

### Firebase Rules & Composite Indexes ማሰራጫ
- **Security Rules**: `firebase deploy --only firestore:rules` (ከ `firestore.rules`)
- **Composite Indexes** (ለ1,000,000 ፓነል ፍለጋ እና ማጣሪያ):
  ```bash
  firebase deploy --only firestore:indexes
  ```
  *(ኢንዴክሶቹ እስኪሰራጩ ድረስ `DbService.queryFormworkPanelsPage` ወደ single-index pagination በራስ-ሰር fallback ያደርጋል።)*

---

## 8. ቁልፍ የፕሮጀክት ፋይሎች (Directory Overview)

- `server.ts` — Express server, security headers (`Permissions-Policy: camera=(self)`), AI proxy routes, Vite integration
- `src/App.tsx` — ዋናው የመተግበሪያ መዋቅር፣ Auth/Role routing እና real-time listeners
- `src/types.ts` — `UserRole` እና ሁሉም የERP data interfaces
- `src/config/navigationAccess.ts` — የ33 ድርሻዎች ፈቃድ እና የዳሰሳ መቆጣጠሪያ
- `src/services/db.ts` — Firestore CRUD, cursor pagination, `getCountFromServer`, offline cache & outbox
- `src/services/panelScanRegistrationService.ts` — QR spec extraction, duplicate detection, collision-safe ID builder
- `src/hooks/useHardwareScanner.ts` — HID keyboard-wedge barcode/QR scanner hook
- `src/components/FormworkManagement.tsx` — የአሉሚኒየም ፎርምወርክ እና 1M-scale መዝገብ UI
- `src/components/QrScannerModal.tsx` — Live camera + photo fallback QR scanner modal
- `firestore.rules` / `firestore.indexes.json` / `firebase-blueprint.json` — የFirebase ደህንነት፣ ኢንዴክስ እና የዳታ ንድፍ
- `security_spec.md` / `backup_strategy.md` — ተጨማሪ የደህንነት እና የBackup መመሪያዎች
