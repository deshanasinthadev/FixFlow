#!/usr/bin/env python3
"""One-time restructuring helper: split RecordPages.tsx into one file per page,
move module pages into src/pages/, and fix all relative import paths."""
import os, re, shutil

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend", "src")
ROOT = os.path.normpath(ROOT)

# ---------- 1. Read RecordPages.tsx and split it ----------
rp = os.path.join(ROOT, "modules", "records", "RecordPages.tsx")
src = open(rp).read()
lines = src.split("\n")

# Find header end: first "export function"
first_export = next(i for i, l in enumerate(lines) if l.startswith("export function"))
header = "\n".join(lines[:first_export])

# Parse import statements from header
import_stmts = re.findall(r"import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+\"([^\"]+)\";", header)
imported_names = {}  # name -> module
for names, mod in import_stmts:
    for n in names.split(","):
        n = n.strip().replace("type ", "")
        if n:
            imported_names[n] = mod

# Helper functions defined in header (money, STATUS_TONE, statusBadge) move to RecordsView
helper_names = ["money", "statusBadge", "STATUS_TONE"]

# Split into page chunks
chunks = []
cur = []
for l in lines[first_export:]:
    if l.startswith("export function ") and cur:
        chunks.append("\n".join(cur))
        cur = [l]
    else:
        cur.append(l)
if cur:
    chunks.append("\n".join(cur))

# Import-path rewrite when files live in src/pages/
PATH_MAP = {
    "../../utils/format": "../lib/format",
    "../../components/ui": "../components/ui",
    "../../app/store": "../app/store",
    "../../domain/calculations": "../domain/calculations",
    "../../domain/types": "../domain/types",
    "../../domain/permissions": "../domain/permissions",
    "../../domain/money": "../domain/money",
    "../../domain/workflows": "../domain/workflows",
    "../../services/salesService": "../services/salesService",
    "../../services/repairService": "../services/repairService",
    "../../services/api": "../services/api",
    "../../lib/auth": "../lib/auth",
    "./shared": "../components/RecordsView",
}

def used(name, text):
    return re.search(r"\b" + re.escape(name) + r"\b", text) is not None

made = []
for chunk in chunks:
    m = re.match(r"export function (\w+)", chunk)
    name = m.group(1)
    # which imported names does this page use?
    used_imports = {}
    for iname, mod in imported_names.items():
        if used(iname, chunk):
            used_imports.setdefault(PATH_MAP.get(mod, mod), []).append(iname)
    imports = []
    if used("useMemo", chunk) or used("useState", chunk) or used("ReactNode", chunk):
        react_names = [n for n in ["useMemo", "useState", "type ReactNode"] if used(n.replace("type ", ""), chunk)]
        imports.append("import { " + ", ".join(react_names) + " } from \"react\";")
    for mod, names in sorted(used_imports.items()):
        imports.append("import { " + ", ".join(sorted(names)) + " } from \"" + mod + "\";")
    helper_used = [h for h in helper_names if used(h, chunk)]
    if helper_used:
        imports.append("import { " + ", ".join(sorted(helper_used)) + " } from \"../components/RecordsView\";")
    body = "\n".join(imports) + "\n\n" + chunk.strip() + "\n"
    fname = os.path.join(ROOT, "pages", name + ".tsx")
    open(fname, "w").write(body)
    made.append(name)
print("pages created:", ", ".join(made))

# ---------- 2. Move helpers into components/RecordsView.tsx ----------
shared_path = os.path.join(ROOT, "modules", "records", "shared.tsx")
shared = open(shared_path).read()
helpers = re.search(r"(function money\(.*?^const STATUS_TONE:.*?^};$)", header, re.M | re.S)
money_fn = re.search(r"(function money\(.*?^\}$)", header, re.M | re.S).group(1)
status_tone = re.search(r"(const STATUS_TONE:.*?^\};$)", header, re.M | re.S).group(1)
status_badge = re.search(r"(function statusBadge\(.*?^\}$)", header, re.M | re.S).group(1)

# extend shared.tsx imports
shared = shared.replace(
    'import { Badge, Card, EmptyState, Select } from "./ui";',
    'import { Badge, Card, EmptyState, Select } from "./ui";\nimport { formatMoney } from "../lib/format";',
)
if "formatMoney" not in shared:
    # fallback: prepend import
    shared = "import { formatMoney } from \"../lib/format\";\n" + shared
if "ReactNode" not in shared.split("\n")[0]:
    shared = shared.replace('from "react";', ', type ReactNode } from "react";').replace("import { useMemo", "import { useMemo", 1)
shared += "\n\n" + money_fn + "\n\n" + status_tone + "\n\n" + status_badge + "\n"
open(os.path.join(ROOT, "components", "RecordsView.tsx"), "w").write(shared)
print("components/RecordsView.tsx written")

# ---------- 3. Move module pages into src/pages/ ----------
moves = {
    "modules/dashboard/DashboardPage.tsx": "pages/DashboardPage.tsx",
    "modules/auth/LoginPage.tsx": "pages/LoginPage.tsx",
    "modules/pos/POSPage.tsx": "pages/POSPage.tsx",
    "modules/sales/SalesPage.tsx": "pages/SalesPage.tsx",
    "modules/ai/AIAssistantPage.tsx": "pages/AIAssistantPage.tsx",
    "modules/ai/AIDiagnosisPage.tsx": "pages/AIDiagnosisPage.tsx",
    "modules/portal/PortalPage.tsx": "pages/PortalPage.tsx",
    "modules/repairs/RepairsPage.tsx": "pages/RepairsPage.tsx",
    "modules/repairs/RepairBoardPage.tsx": "pages/RepairBoardPage.tsx",
    "modules/repairs/RepairIntakePage.tsx": "pages/RepairIntakePage.tsx",
    "modules/repairs/RepairDetailPage.tsx": "pages/RepairDetailPage.tsx",
    "modules/repairs/shared.ts": "pages/repairHelpers.ts",
}
for old, new in moves.items():
    o = os.path.join(ROOT, old)
    n = os.path.join(ROOT, new)
    text = open(o).read()
    # fix import prefixes: files were 2 levels deep (modules/x/) -> now 1 (pages/)
    text = text.replace("from \"../../", "from \"../")
    text = text.replace("from \"./shared\"", "from \"./repairHelpers\"")
    open(n, "w").write(text)
    os.remove(o)
    print("moved", old, "->", new)

# remove emptied modules dir + old files
shutil.rmtree(os.path.join(ROOT, "modules"), ignore_errors=True)

# ---------- 4. Fix App.tsx imports ----------
app = os.path.join(ROOT, "App.tsx")
text = open(app).read()
# Replace the multi-line RecordPages import with one import per page file.
m = re.search(r"import \{([^}]*)\} from \"\./modules/records/RecordPages\";", text)
if m:
    names = [n.strip() for n in m.group(1).split(",") if n.strip()]
    replacement = "\n".join(f'import {{ {n} }} from "./pages/{n}";' for n in names)
    text = text[: m.start()] + replacement + text[m.end():]
# Simple module page imports
text = re.sub(r"from \"\./modules/[a-z]+/", "from \"./pages/", text)
open(app, "w").write(text)
print("App.tsx imports rewritten")
