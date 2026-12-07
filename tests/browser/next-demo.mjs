import assert from "node:assert/strict";

export async function runNextDemoAudit({run, send, has, until, button, input, errors, base}) {
  const get = async (path) => {
    const response = await fetch(new URL("/api/" + path, base));
    assert.equal(response.status, 200, path);
    return response.json();
  };
  const entity = async (name) => (await get("data?entity=" + name)).data;
  const navigate = async (label) => {
    await until(() => run(`[...document.querySelectorAll('aside .nav-item')].find(el => el.textContent.trim()===${JSON.stringify(label)})?.click() ?? !!document.querySelector('aside .nav-item')`), label);
    await until(() => run(`document.querySelector('aside .nav-item.active')?.textContent.trim()===${JSON.stringify(label)}`), label);
  };
  const expected = {
    "Repairs":"repairs","Quotations":"quotations","Customers":"customers","Technicians":"repairs",
    "Invoices":"invoices","Payments":"payments","Products":"products","Purchases":"purchases",
    "Suppliers":"suppliers","Stock Movements":"stockMovements","Expenses":"expenses",
    "Active Warranties":"warranties","Warranty Claims":"warrantyClaims","Audit Log":"auditLogs",
  };
  assert.equal((await get("health")).connection.database_name,"fixflow_demo_next");
  await until(() => run("performance.getEntriesByType('resource').some(r=>r.name.endsWith('/api/dashboard') && r.responseEnd>0)"), "Dashboard preload");
  await button("Sign In →");
  await has("Demo workspace");
  const dashboard = await get("dashboard");
  for (const [label, key] of [["Today","today"],["This Week","week"],["This Month","month"],["This Year","year"]]) {
    await button(label);
    const {start,today,totals} = dashboard.periods[key];
    await until(() => run(`document.querySelector('[data-testid=dashboard-range-total]')?.textContent.includes(${JSON.stringify(`${start} to ${today} · Rs. ${totals.revenue.toLocaleString("en-LK")}`)})`), label + " revenue");
  }
  const products = await entity("products");
  const product = products.find((item) => item.name === "DDR3 4GB RAM");
  assert(product?.stock > 0);
  await navigate("POS");
  await until(() => run("document.querySelectorAll('[data-testid=pos-product]').length === 100"), "100 visible POS cards");
  await input('input[placeholder="Search products or scan barcode..."]', product.barcode);
  await until(() => run("document.querySelectorAll('[data-testid=pos-product]').length === 1"), "Barcode search");
  await run("document.querySelector('[data-testid=pos-product]').click()");
  await until(() => run("[...document.querySelectorAll('main button')].some(b=>b.textContent.includes('Complete Payment') && !b.disabled)"), "Checkout enabled");
  await run("[...document.querySelectorAll('main button')].find(b=>b.textContent.includes('Complete Payment')).click()");
  await button("Confirm Payment");
  await has("Payment Successful");
  const invoiceNo = await run("document.body.innerText.match(/INV-[0-9a-f-]{36}/)?.[0]");
  assert(invoiceNo, "Checkout invoice number");
  const [invoices,payments,movements,stock] = await Promise.all(["invoices","payments","stockMovements","products"].map(entity));
  assert.equal(Number(invoices.find((record) => record.invoiceNo === invoiceNo)?.total),2500);
  assert.equal(Number(payments.find((record) => record.invoiceNo === invoiceNo)?.amount),2500);
  assert.equal(movements.find((record) => record.reference === invoiceNo && record.productId === product.id)?.qty,-1);
  assert.equal(stock.find((record) => record.id === product.id)?.stock,product.stock-1);
  console.log("Browser checkout verified",invoiceNo,product.sku,product.stock,"→",product.stock-1);
  await button("Invoice History");
  await has(invoiceNo);
  await navigate("Products");
  await until(() => run(`[...document.querySelectorAll('main tr')].some(row=>row.innerText.includes(${JSON.stringify(product.sku)}) && row.innerText.includes(${JSON.stringify(String(product.stock-1))}))`),"Updated product stock");
  const pages = await run("[...document.querySelectorAll('aside .nav-item')].map(el=>el.textContent.trim()).filter(label=>label!=='Help & Support')");
  const evidence = [];
  for (const label of pages) {
    await navigate(label);
    if (expected[label]) {
      await until(() => run("document.querySelectorAll('main tbody tr').length > 0 || document.querySelectorAll('main .card').length > 2"), label + " populated");
    }
    const page = await run(`({ label:${JSON.stringify(label)}, heading:document.querySelector('main h1, main h2')?.innerText, rows:document.querySelectorAll('main tbody tr').length, cards:document.querySelectorAll('main .card').length })`);
    assert(page.heading || page.cards > 0, label);
    assert(await run("!document.querySelector('main [role=alert]')"), label + " displays an error");
    evidence.push(page);
  }
  console.log("Visited "+evidence.length+" sidebar pages.");
  await navigate("Customer Portal");
  await has("Repair History");
  await navigate("AI Business Assistant");
  await button("Which products sold the most this month?");
  await has("Top stocked products by units sold this month");
  await navigate("Stock Forecast");
  await until(() => run("document.querySelectorAll('main tbody tr').length > 0"), "Stock forecast table");
  await navigate("AI Diagnosis");
  await button("⚡ Analyze Problem");
  await has("Possible Causes");
  await run("setTimeout(() => location.reload(), 0); true");
  await has("Today's Revenue");
  await navigate("Invoices");
  await has(invoiceNo);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({invoiceNo, product:product.sku, stockBefore:product.stock, stockAfter:product.stock-1, checks:evidence},null,2));
}
