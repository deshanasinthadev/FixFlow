====================================================
 FixFlow - Repair Shop Management
 READ THIS FIRST  (2 minutes)
====================================================

WHAT THIS IS
  A complete repair-shop system: customers, devices, repair jobs,
  AI fault diagnosis, inventory, POS sales, invoices, payments,
  warranties, reports and a customer portal.
  Everything runs on this PC. No cloud account is needed.

BEFORE YOU START (one time)
  1. Install Node.js LTS ......... https://nodejs.org
  2. Install Python 3.10-3.12 .... https://python.org
     (tick "Add Python to PATH" in the installer)

INSTALL (one time, 2-5 minutes)
  1. Copy this folder somewhere permanent, for example C:\FixFlow
     Do NOT run it from inside the zip file.
  2. Double-click  "Setup FixFlow.bat"
  3. Wait for "Setup finished"

START FIXFLOW (every day)
  Double-click "FixFlow" on the desktop, or "FixFlow.bat".
  Your browser opens http://localhost:8080
  Keep the black window open while you work; close it to stop.

FIRST LOGIN
  Email:    admin@fixflow.com
  Password: Demo@123

  IMPORTANT - change this password on day one:
     node scripts\fixflow.mjs set-password admin@fixflow.com "YourNewPassword"
  (Run it from a Command Prompt opened in this folder, with FixFlow stopped.)

  Other starter accounts (same password):
     manager@fixflow.com     technician@fixflow.com
     cashier@fixflow.com     customer1@fixflow.com ... customer12@fixflow.com

REMOVE THE SAMPLE DATA
  New installations contain demonstration records so every screen has
  something to show. To start with an empty shop (keeps your users,
  branches and settings):
     node scripts\fixflow.mjs reset --yes

BACKUP (do this every week)
     node scripts\fixflow.mjs backup
  The file is written to the "backups" folder - copy it to a USB drive.
  To restore:
     node scripts\fixflow.mjs restore backups\<file>.json

STOP / STATUS
  Stop   : "Stop FixFlow.bat"  (or close the black window)
  Status : node scripts\fixflow.mjs status
  Logs   : .data\logs\api.log, ai.log, database.log

MORE HELP
  docs\CUSTOMER_GUIDE_SI.md   - full guide in Sinhala
  docs\DEPLOYMENT_GUIDE.md    - installation, MySQL option, networking,
                                security checklist, troubleshooting

TROUBLE?
  Run "Setup FixFlow.bat" again - it repairs the installation and never
  deletes your records.
====================================================
