# FixFlow viva guide

## Project එක මොකක්ද?

FixFlow කියන්නේ electronics repair shop එකකට repair jobs, spare parts, POS sales, invoices, සහ payments එකම system එකක manage කරන්න පුළුවන් application එකක්. Customer කෙනෙකුගේ laptop එක on වෙන්නේ නැත්නම්, shop එක complaint එක record කරනවා. System එක fault එකක් suggest කරලා suitable technician කෙනෙක් හොයන්න උදව් කරනවා. Customer ට repair status එක track කරන්න පුළුවන්.

**Aim එක** තමයි intake එකේ සිට invoice සහ payment දක්වා workflow එක trace කරන්න පුළුවන් විදිහට තබන එක. AI suggestion එක technician review කරනවා.

## Layers තුන

| Layer | ලේසි explanation එක | Viva එකේදී open කරන්න |
|---|---|---|
| Presentation | React forms, pages සහ dashboard එක user ට පෙන්වනවා. | [ConnectedWorkspace.tsx](<../../frontend/connected/src/app/ConnectedWorkspace.tsx>) · [Next demo page.tsx](../../frontend/src/app/page.tsx) |
| Business logic | Node REST requests validate කරලා roles, status changes, billing rules, technician assignment සහ Python calls handle කරනවා. | [Node server](../../server/index.mjs) · [services](../../server/services) |
| Data | MySQL tables records තියාගන්නවා. SQL joins සහ foreign keys එක්ක jobs, invoices සහ payments සම්බන්ධ කරනවා. | [MySQL connection](../../server/config/mysql-connection.mjs) · [core SQL](../../database/migrations/001-core.sql) · [operations SQL](../../database/migrations/002-operations.sql) |

## Repair එකක් demo කරන පිළිවෙළ

1. Customer register හෝ sign in කරන්න. Node password එක Argon2id hash එකට compare කරනවා. Signed JWT එක 15 minutes වලින් expire වෙනවා. [Authentication](../../server/authentication/jwt-and-passwords.mjs)
2. Device category, brand, model, සහ complaint එක දාලා job එක create කරන්න. MySQL transaction එක device record, job record සහ first event එක එකට save කරනවා. [Repair intake](../../server/services/repair-intake.mjs)
3. Diagnosis request එක යවන්න. Python model එක past synthetic examples වලින් fault එකක් rank කරනවා. Similar same-fault examples වලින් cost සහ time estimate කරනවා. [Python predictor](../../ai/repair_prediction_model.py) · [AI implementation guide](../ai/AI_IMPLEMENTATION_GUIDE.md)
4. Admin estimated minutes සහ needed skills දාලා assignment request එක යවනවා. Available, matching technicians අතර capacity එක තුළ අඩු projected utilization තියෙන කෙනා first එනවා. [Allocation adapter](../../server/services/technician-allocation.mjs) · [Ranking](<../../frontend/connected/src/domain/allocation.ts>)
5. Technician diagnosing, repairing, testing, සහ completed stages update කරනවා. Completion එකට passing quality check එක අවශ්‍යයි. Customer තමන්ගේ timeline එක බලනවා. [Repair progress](../../server/services/repair-progress.mjs) · [Customer screen](<../../frontend/connected/src/app/ConnectedWorkspace.tsx>)
6. Parts, labour සහ discount එක්ක invoice එක generate කරලා payment එක record කරන්න. POS sale එකක් වුණාම stock movement, invoice සහ payment records transaction එකක save වෙනවා. [Repair billing](../../server/services/commerce.mjs) · [POS service](../../server/services/retail.mjs)

## Lecturer questions and short answers

| Lecturer අහන්න පුළුවන් question එක | Short answer |
|---|---|
| REST API කියන්නේ මොකක්ද? | React client එක resource URLs වලට HTTP requests යවනවා. `GET /api/repairs` repairs list කරනවා. `POST /api/repairs` request එකෙන් job එක create කරනවා. [Router](../../server/index.mjs) |
| JWT එක verify කරන්නේ කොහොමද? | Node HS256 signature, issuer, audience, expiry සහ active account එක check කරනවා. Customer ට own jobs, technician ට assigned jobs, admin ට administrative access ලැබෙනවා. [JWT code](../../server/authentication/jwt-and-passwords.mjs) |
| SQL relationship එකක් show කරන්න පුළුවන්ද? | `accounts.id` customer device එකේ foreign key එකට link වෙනවා. Device එක repair job එකටත් invoice එක payment table එකටත් link වෙනවා. [Schema](../../database/migrations/001-core.sql) |
| ML algorithm එක මොකක්ද? | Multinomial naive Bayes fault rank කරනවා. Same fault එකේ similar records වල similarity-weighted average එකෙන් cost සහ time estimate කරනවා. [Model](../../ai/repair_prediction_model.py) |
| Model accuracy claim එක මොකක්ද? | Synthetic data වල held-out rows 15ක් test කළා. ඒ split එකේ fault 15ක් correct. Real workshop data එකක accuracy measure කරලා නැහැ. [Evaluation](../ai/AI_IMPLEMENTATION_GUIDE.md#training-data-and-evaluation) |
| Technician තෝරන්නේ next free කෙනා ද? | Availability, device specialization, required skills, current assigned minutes සහ new job duration බලනවා. Capacity ඉක්මවන්නේ නැති candidates projected utilization අනුව rank කරනවා. [Allocation source](<../../frontend/connected/src/domain/allocation.ts>) |
| Chatbot සහ diagnosis එක connect ද? | Copilot Node එකේ intents සහ role-scoped data handle කරනවා. Device question එකකට Python advice ගන්න පුළුවන්. Some write actions confirm කරන්න ඕනේ. [Copilot service](../../server/services/copilot.mjs) |
| Files store කරන්නේ කොහෙද? | Configured connected app එක receipt bytes private GCS bucket එකට save කරනවා. MySQL එකේ object reference එක තියෙනවා. Live bucket test එක credentials ලැබුණාම කරන්න තියෙනවා. [Receipt handler](../../server/services/expense-receipts.mjs) |
| Figma කොහෙද? | Original Figma Make package එකේ React prototype සහ site settings තියෙනවා. Live design-file access repository එකෙන් verify කරන්න බැරි වුණා. [Figma Make settings](<../../frontend/connected/.figma/make/site.json>) |
| Next.js demo එක වෙනස් වෙන්නේ කොහොමද? | ඒක වෙනම synthetic MySQL schema එකක run වෙනවා. Role picker එක presentation එකට. Connected workspace එකෙන් JWT login සහ actual technician ranking demonstrate කරන්න. [Next session](../../frontend/src/lib/workspace-provider.tsx) |

Connected repair, checkout and reporting workflows and synthetic model inference were exercised locally. Live cloud storage, real-world model evaluation and published Figma design verification remain incomplete. Real payment gateway integration and training on authorized repair records are future work.
