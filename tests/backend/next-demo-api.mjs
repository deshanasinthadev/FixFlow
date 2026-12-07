import assert from "node:assert/strict";

const base = new URL("/api/", process.env.FIXFLOW_NEXT_TEST_ORIGIN ?? "http://127.0.0.1:3000");
assert(["127.0.0.1", "localhost"].includes(base.hostname), "Run this against a local demo");
const mysqlPort = Number(process.env.FIXFLOW_NEXT_TEST_MYSQL_PORT ?? 13316);
async function request(path, method = "GET", body) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: body ? {"Content-Type":"application/json"} : undefined,
    body: body && JSON.stringify(body),
  });
  const result = await response.json();
  assert(response.ok, path+" "+response.status+" "+JSON.stringify(result));
  return result;
}

const minima = {
  products:100,customers:50,users:14,devices:75,repairs:75,repairParts:25,repairActivity:100,
  quotations:50,invoices:60,payments:50,returns:15,suppliers:15,purchases:30,
  stockMovements:150,expenses:60,warranties:40,warrantyClaims:10,notifications:100,
  aiDiagnostics:50,messages:100,aiConversations:30,auditLogs:100,
};
const health = await request("health");
assert.deepEqual(health.connection,{database_name:"fixflow_demo_next",mysql_port:mysqlPort});
const rows = Object.fromEntries(await Promise.all(Object.keys(minima).map(async (name) => {
  const {data} = await request("data?entity="+name);
  assert(data.length >= minima[name],name);
  return [name,data];
})));
assert.equal(rows.users.filter((user) => user.role === "Technician").length,10);
assert(rows.invoices.filter((row) => row.type === "Sale").length>=60);
const {kpis,periods,workloads} = await request("dashboard");
assert.equal(workloads.length,10);
assert.equal(kpis.totalProducts,rows.products.length);
assert.equal(kpis.activeRepairs,rows.repairs.filter((r) => !["Delivered","Cancelled"].includes(r.status)).length);
const day = (value) => new Date(Date.parse(value)+19_800_000).toISOString().slice(0,10);
for (const [label,{start,today,totals,series}] of Object.entries(periods)) {
  const within = (date) => date && day(date)>=start && day(date)<=today;
  const invoices = rows.invoices.filter((invoice) => within(invoice.date));
  const expenses = rows.expenses.filter((expense) => within(expense.date)).reduce((sum,expense) => sum+Number(expense.amount),0);
  const refunds = rows.returns.filter((row) => within(row.date)).reduce((sum,row) => sum+Number(row.refundAmount),0);
  assert.equal(totals.revenue,invoices.reduce((sum,row) => sum+Number(row.total)-Number(row.tax),0)-refunds,label);
  assert.equal(totals.expenses,expenses,label);
  assert.equal(totals.revenue,series.reduce((sum,bucket) => sum+bucket.revenue,0),label);
}

if (process.argv.includes("--actions")) {
  assert.equal(process.env.FIXFLOW_DEMO_BROWSER_TEST, "isolated", "Use a separate seeded demo instance for write checks");
  const testSku = "VERIFY-"+crypto.randomUUID().slice(0,12);
  const {data:product} = await request("data","POST",{entity:"products",record:{
    sku:testSku,name:"Temporary verification service",category:"Services",costPrice:"0",sellingPrice:"100",stock:0,
  }});
  try {
    const {data:edited} = await request("data","PUT",{entity:"products",id:product.id,record:{sellingPrice:"125"}});
    assert.equal(Number(edited.sellingPrice),125);
    assert.equal(Number((await request("data?entity=products")).data.find((row) => row.id === product.id).sellingPrice),125);
    console.log("Product create and edit persisted.");
  } finally {
    await request("data?entity=products&id="+product.id,"DELETE");
  }
  assert(!(await request("data?entity=products")).data.some((row) => row.id===product.id));
  console.log("Temporary product deletion persisted.");
  const prompts = [
    "Which products sold the most this month?",
    "Which repairs are taking too long?",
    "Which items need restocking?",
    "What is today's revenue?",
    "Show pending repairs.",
    "Which technician is available?",
    "Diagnose a laptop that is not turning on.",
  ];
  for (const message of prompts) {
    const {answer,table} = await request("ai","POST",{mode:"chat",message});
    assert(answer && table?.columns?.length && table.rows.length,answer);
    console.log(message+" "+answer);
  }
}
console.log("MySQL connection and 22 populated endpoints verified.",health.connection);
console.log("Dashboard totals verified.",{today:kpis.todayRevenue,sales:kpis.todaySales,active:kpis.activeRepairs,lowStock:kpis.lowStockCount});
