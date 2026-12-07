"use client";
import React, { useState } from "react";
import { useApp } from "@/lib/workspace-provider";
import { Badge, SectionTitle, Modal, Field, Empty } from "./SharedControls";
import { fmtRs, num, CATEGORIES, timeAgo, uid } from "@/lib/utils";
import { Plus, Search, QrCode, Printer, ArrowLeftRight } from "lucide-react";

export function Products() {
  const { data, save, update, remove, toast, search, go } = useApp();
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState<number | null>(null);
  const [adj, setAdj] = useState<any | null>(null);
  const [adjQty, setAdjQty] = useState(0);
  const blank = { name:"",sku:"",barcode:"",category:"Accessories",brand:"",costPrice:"",sellingPrice:"",stock:"",minStock:5,warrantyPeriod:"6 Months",supplierName:"",description:"" };
  const [f, setF] = useState<any>(blank);
  const all: any[] = data.products ?? [];
  const query = (q || search).toLowerCase();
  const list = all.filter((p) => (cat === "All" || p.category === cat) && (!query || `${p.name} ${p.sku} ${p.barcode}`.toLowerCase().includes(query)));
  const stockVal = all.reduce((a: number, p: any) => a + num(p.costPrice) * num(p.stock), 0);

  const stockStatus = (p: any) => p.category === "Services" ? "Service" : (p.stock ?? 0) === 0 ? "Out of Stock" : (p.stock ?? 0) <= (p.minStock ?? 5) ? "Low Stock" : "In Stock";
  const exportStock = () => {
    const columns = ["sku","name","category","stock","minStock","costPrice","sellingPrice"];
    const csvField = (value: unknown) => {
      const cell = String(value ?? "");
      return '"' + (/^[=+@-]/.test(cell) ? "'" : "") + cell.replaceAll('"','""') + '"';
    };
    const csv = [columns.join(","),...list.map((product) => columns.map((key) => csvField(product[key])).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "fixflow-demo-stock.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };

  return (
    <div className="animate-fade">
      <SectionTitle title="Inventory Management" sub="Products, stock levels and valuations" right={<><button className="btn-ghost" onClick={exportStock}>⬇ Export</button><button className="btn-primary" onClick={() => { setEdit(null); setF(blank); setShow(true); }}><Plus size={15} /> Add Product</button></>} />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        {[["Total Products", String(all.length)], ["Total Stock", String(all.reduce((a: number, p: any) => a + num(p.stock), 0))], ["Stock Value", fmtRs(stockVal)], ["Low Stock", String(all.filter((p: any) => (p.stock ?? 0) <= (p.minStock ?? 5) && (p.stock ?? 0) > 0).length)], ["Out of Stock", String(all.filter((p: any) => (p.stock ?? 0) === 0).length)]].map(([l, v]) => (
          <div key={l} className="card p-4"><div className="text-[12px] text-slate-400">{l}</div><div className="text-[20px] font-extrabold text-white">{v}</div></div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5 mb-3">{["All", ...CATEGORIES].map((c) => <button key={c} className={`tab-btn !text-[12px] ${cat === c ? "active" : ""}`} onClick={() => setCat(c)}>{c}</button>)}</div>
      <div className="relative mb-3 max-w-[420px"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input className="input !pl-9" placeholder="Search SKU, name, barcode..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="tbl w-full min-w-[1020px]">
        <thead><tr><th>SKU</th><th>Product</th><th>Category</th><th>Cost</th><th>Price</th><th>Stock</th><th>Min</th><th>Warranty</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{list.map((p: any) => (
          <tr key={p.id}>
            <td className="text-slate-400 font-mono text-[12px]">{p.sku}</td>
            <td><div className="font-bold text-white">{p.name}</div><div className="text-[11px] text-slate-500">{p.brand} • {p.barcode}</div></td>
            <td className="text-slate-300">{p.category}</td>
            <td className="text-slate-300">{fmtRs(num(p.costPrice))}</td>
            <td className="font-bold text-white">{fmtRs(num(p.sellingPrice))}</td>
            <td className={`font-extrabold ${(p.stock ?? 0) === 0 ? "text-red-400" : (p.stock ?? 0) <= (p.minStock ?? 5) ? "text-amber-300" : "text-green-400"}`}>{p.stock}</td>
            <td className="text-slate-400">{p.minStock}</td>
            <td className="text-slate-400 text-[12px]">{p.warrantyPeriod}</td>
            <td><Badge s={stockStatus(p)} /></td>
            <td><div className="flex gap-1.5"><button className="btn-ghost !py-1 !px-2.5 !text-[12px]" disabled={p.category === "Services"} onClick={() => { setAdj(p); setAdjQty(0); }}>Adjust</button><button className="btn-ghost !py-1 !px-2.5 !text-[12px]" onClick={() => go("movements",p.id)}>History</button><button className="btn-ghost !py-1 !px-2.5 !text-[12px]" onClick={() => { setEdit(p.id); setF(Object.fromEntries(Object.entries(blank).map(([key,value]) => [key,p[key] ?? value]))); setShow(true); }}>Edit</button></div></td>
          </tr>
        ))}</tbody>
      </table></div>{list.length === 0 && <Empty title="No products" />}</div>

      {show && (
        <Modal title={edit ? "Edit Product" : "Add Product"} sub="Product details and pricing" onClose={() => setShow(false)} wide>
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="Product Name *"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="RAM 8GB DDR4" /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="SKU"><input className="input" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} placeholder="RAM-8G-D4" /></Field><Field label="Barcode"><input className="input" value={f.barcode} onChange={(e) => setF({ ...f, barcode: e.target.value })} placeholder="47900..." /></Field></div>
            <div className="grid grid-cols-3 gap-3"><Field label="Category"><select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field><Field label="Brand"><input className="input" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></Field><Field label="Supplier"><input className="input" value={f.supplierName} onChange={(e) => setF({ ...f, supplierName: e.target.value })} /></Field></div>
            <div className="grid grid-cols-2 gap-3"><Field label="Cost Price (Rs)"><input className="input" type="number" value={f.costPrice} onChange={(e) => setF({ ...f, costPrice: e.target.value })} /></Field><Field label="Selling Price (Rs)"><input className="input" type="number" value={f.sellingPrice} onChange={(e) => setF({ ...f, sellingPrice: e.target.value })} /></Field></div>
            <div className="grid grid-cols-3 gap-3"><Field label={edit ? "Current Stock" : "Opening Stock"}><input className="input" type="number" min={0} disabled={Boolean(edit) || f.category === "Services"} value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} /></Field><Field label="Min Stock"><input className="input" type="number" value={f.minStock} onChange={(e) => setF({ ...f, minStock: e.target.value })} /></Field><Field label="Warranty"><select className="input" value={f.warrantyPeriod} onChange={(e) => setF({ ...f, warrantyPeriod: e.target.value })}>{[...new Set([f.warrantyPeriod,"None","3 Months","6 Months","1 Year","3 Years"])].map((w) => <option key={w}>{w}</option>)}</select></Field></div>
            <div className="md:col-span-2"><Field label="Description"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
          </div>
          <div className="flex gap-2 mt-4">
            {edit && <button className="btn-ghost flex-1 justify-center" onClick={async () => {
              if (!window.confirm("Delete this demo product? Products referenced by transactions are retained.")) return;
              await remove("products",edit);
              setShow(false);
              toast("Product deleted");
            }}>Delete Product</button>}
            <button className="btn-ghost flex-1 justify-center" onClick={() => setShow(false)}>Cancel</button>
            <button className="btn-primary flex-1 justify-center" disabled={!f.name.trim()} onClick={async () => {
              const {stock,...details} = f;
              const record = {...details, costPrice:String(f.costPrice || 0), sellingPrice:String(f.sellingPrice || 0),minStock:Number(f.minStock),sku:f.sku || uid("SKU-")};
              if (edit) await update("products",edit,record);
              else await save("products",{...record,stock:f.category === "Services" ? 0 : Number(stock || 0)});
              setShow(false);
              toast("Product saved");
            }}>Save Product</button>
          </div>
        </Modal>
      )}
      {adj && (
        <Modal title={`Adjust Stock — ${adj.name}`} sub={`Current: ${adj.stock}`} onClose={() => setAdj(null)}>
          <Field label="Adjustment (+/- quantity)"><input className="input" type="number" value={adjQty} onChange={(e) => setAdjQty(Number(e.target.value))} /></Field>
          <Field label="Reason"><select className="input"><option>Stock count correction</option><option>Damaged</option><option>Found stock</option><option>Transfer</option></select></Field>
          <button className="btn-primary w-full justify-center mt-3" disabled={!adjQty || num(adj.stock) + adjQty < 0} onClick={async () => { await save("stockMovements", { productId: adj.id, type: "Adjustment", qty: adjQty, reference: "Manual" }); setAdj(null); toast("Stock adjusted"); }}>Apply Adjustment</button>
        </Modal>
      )}
    </div>
  );
}

export function Movements() {
  const { data, param, go } = useApp();
  const [filter, setFilter] = useState("All");
  const list = (data.stockMovements ?? []).filter((m) => (filter === "All" || m.type === filter) && (!param || m.productId === Number(param)));
  return (
    <div className="animate-fade">
      <SectionTitle title="Stock Movements" sub={param ? data.products?.find((product) => product.id === Number(param))?.name : "Recorded inventory changes"} right={param ? <button className="btn-ghost" onClick={() => go("movements")}>All Products</button> : undefined} />
      <div className="flex gap-1.5 mb-3 flex-wrap">{["All", "Purchase", "Sale", "Repair Usage", "Return", "Adjustment", "Damaged", "Transferred"].map((t) => <button key={t} className={`tab-btn !text-[12px] ${filter === t ? "active" : ""}`} onClick={() => setFilter(t)}>{t}</button>)}</div>
      <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="tbl w-full min-w-[780px]">
        <thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Qty</th><th>Reference</th><th>User</th></tr></thead>
        <tbody>{list.map((m: any) => (
          <tr key={m.id}><td className="text-slate-400 text-[12px]">{timeAgo(m.createdAt)}</td><td className="font-semibold text-white">{m.productName}</td><td>{m.type}</td><td className={`font-extrabold ${num(m.qty) < 0 ? "text-red-400" : "text-green-400"}`}>{num(m.qty) > 0 ? "+" : ""}{m.qty}</td><td className="text-blue-400 text-[12px]">{m.reference}</td><td className="text-slate-400">{m.user}</td></tr>
        ))}</tbody>
      </table></div>{list.length === 0 && <Empty title="No movements" />}</div>
    </div>
  );
}

export function Purchases() {
  const { data, save, update, toast, param } = useApp();
  const stocked = (data.products ?? []).filter((p) => p.category !== "Services");
  const first = stocked.find((p) => p.id === param) ?? stocked[0];
  const [show, setShow] = useState(Boolean(param));
  const [sup, setSup] = useState(data.suppliers?.[0]?.name ?? "");
  const [items, setItems] = useState([{ name: first?.name ?? "", qty: 1, price: num(first?.costPrice) }]);
  const list: any[] = data.purchases ?? [];
  const total = items.reduce((a, i) => a + num(i.qty) * num(i.price), 0);
  const month = new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",timeZone:"Asia/Colombo"});
  return (
    <div className="animate-fade">
      <SectionTitle title="Purchase Management" sub="Supplier orders with auto stock-in" right={<button className="btn-primary" onClick={() => setShow(true)}><Plus size={15} /> New Purchase</button>} />
      <div className="grid grid-cols-3 gap-3 mb-4 max-w-[800px]">
        {[["Total Purchases", fmtRs(list.reduce((a, p) => a + num(p.total), 0))], ["Unpaid Purchase Orders", String(list.filter((p) => p.paymentStatus !== "Paid").length)], ["This Month", String(list.filter((p) => p.date && month.format(new Date(p.date)) === month.format(new Date())).length)]].map(([l, v]) => <div key={l} className="card p-4"><div className="text-[12px] text-slate-400">{l}</div><div className="text-[19px] font-extrabold text-white">{v}</div></div>)}
      </div>
      <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="tbl w-full min-w-[820px]">
        <thead><tr><th>Purchase ID</th><th>Supplier</th><th>Items</th><th>Total</th><th>Payment</th><th>Date</th><th>Status</th><th></th></tr></thead>
        <tbody>{list.map((p: any) => (
          <tr key={p.id}><td className="font-bold text-blue-400">{p.purchaseId}</td><td className="font-semibold text-white">{p.supplierName}</td><td className="text-slate-400 text-[12px]">{Array.isArray(p.items) ? p.items.map((i: any) => `${i.name}×${i.qty}`).join(", ") : "—"}</td><td className="font-bold text-white">{fmtRs(num(p.total))}</td><td><Badge s={p.paymentStatus === "Paid" ? "Paid" : p.paymentStatus === "Partial" ? "Partial" : "Pending"} /></td><td className="text-slate-400 text-[12px]">{timeAgo(p.date)}</td><td><Badge s={p.status === "Received" ? "Completed" : "Pending"} /></td>
            <td>{p.status !== "Received" ? <button className="btn-primary !py-1 !px-3 !text-[12px]" onClick={async () => {
              await update("purchases", p.id, { status: "Received" });
              toast("Stock received — inventory increased");
            }}>Receive Stock</button> : <button className="btn-ghost !py-1 !px-3 !text-[12px]" onClick={() => window.print()}><Printer size={13} /> Invoice</button>}</td></tr>
        ))}</tbody>
      </table></div></div>
      {show && (
        <Modal title="New Purchase Order" onClose={() => setShow(false)} wide>
          <Field label="Supplier"><select className="input" value={sup} onChange={(e) => setSup(e.target.value)}>{(data.suppliers ?? []).map((s) => <option key={s.id}>{s.name}</option>)}</select></Field>
          {items.map((it, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 mt-2">
              <select className="input col-span-6" value={it.name} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, name: e.target.value, price:num(stocked.find((p) => p.name === e.target.value)?.costPrice) } : x)))}>{stocked.map((p) => <option key={p.id}>{p.name}</option>)}</select>
              <input className="input col-span-3" type="number" value={it.qty} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)))} />
              <input className="input col-span-3" type="number" value={it.price} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))} />
            </div>
          ))}
          <button className="btn-ghost !text-[12px] mt-2" disabled={!first} onClick={() => setItems([...items, { name:first.name, qty:1, price:num(first.costPrice) }])}>+ Add item</button>
          <div className="flex justify-between p-3 rounded-xl mt-3" style={{ background: "rgba(47,123,255,0.08)" }}><span className="font-semibold text-slate-300">Total</span><span className="text-[20px] font-extrabold text-white">{fmtRs(total)}</span></div>
          <div className="flex gap-2 mt-3"><button className="btn-ghost flex-1 justify-center" onClick={async () => { await save("purchases", { purchaseId: uid("PO-"), supplierName: sup, items, total: String(total), paymentStatus: "Pending", status: "Draft" }); setShow(false); toast("Purchase saved"); }}>Save Draft</button><button className="btn-primary flex-1 justify-center" onClick={async () => { await save("purchases", { purchaseId: uid("PO-"), supplierName: sup, items, total: String(total), paymentStatus: "Pending", status: "Ordered" }); setShow(false); toast("Order placed"); }}>Place Order</button></div>
        </Modal>
      )}
    </div>
  );
}

export function Suppliers() {
  const { data, save, toast } = useApp();
  const [show, setShow] = useState(false);
  const [sel, setSel] = useState<any | null>(null);
  const [f, setF] = useState({ name: "", contact: "", email: "", phone: "", address: "" });
  const list: any[] = data.suppliers ?? [];
  return (
    <div className="animate-fade">
      <SectionTitle title="Suppliers" sub="Vendor profiles, history & outstanding" right={<button className="btn-primary" onClick={() => setShow(true)}><Plus size={15} /> Add Supplier</button>} />
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {list.map((s: any) => (
          <div key={s.id} className="card card-hover p-5 cursor-pointer" onClick={() => setSel(s)}>
            <div className="flex items-center gap-3"><div className="w-12 h-12 rounded-2xl flex items-center justify-center text-[20px]" style={{ background: "rgba(47,123,255,0.1)" }}>🏭</div><div><div className="font-bold text-white">{s.name}</div><div className="text-[12px] text-slate-400">{s.contact} • {s.phone}</div></div></div>
            <div className="grid grid-cols-2 gap-2 mt-3 text-[12px]">
              <div className="p-2.5 rounded-xl bg-white/5"><div className="text-slate-500">Total Purchases</div><div className="font-bold text-white">{fmtRs(num(s.totalPurchases))}</div></div>
              <div className="p-2.5 rounded-xl bg-white/5"><div className="text-slate-500">Outstanding</div><div className={`font-bold ${num(s.outstanding) > 0 ? "text-amber-300" : "text-green-400"}`}>{fmtRs(num(s.outstanding))}</div></div>
            </div>
            <div className="text-[12px] text-slate-500 mt-2">Last purchase: {s.lastPurchase ? timeAgo(s.lastPurchase) : "recently"}</div>
          </div>
        ))}
      </div>
      {show && (
        <Modal title="Add Supplier" onClose={() => setShow(false)}>
          <div className="space-y-3">
            <Field label="Supplier Name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Contact Person"><input className="input" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></Field><Field label="Phone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field></div>
            <Field label="Email"><input className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field label="Address"><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
            <button className="btn-primary w-full justify-center" onClick={async () => { await save("suppliers", { ...f, outstanding: "0", totalPurchases: "0" }); setShow(false); toast("Supplier added"); }}>Save Supplier</button>
          </div>
        </Modal>
      )}
      {sel && (
        <Modal title={sel.name} sub={`${sel.contact} • ${sel.phone} • ${sel.email}`} onClose={() => setSel(null)} wide>
          <div className="grid md:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-white/5"><div className="text-[12px] text-slate-400">Outstanding Balance</div><div className="text-[22px] font-extrabold text-amber-300">{fmtRs(num(sel.outstanding))}</div><button className="btn-primary !text-[12px] mt-2" onClick={() => toast("Payment recorded")}>Pay Now</button></div>
            <div className="p-4 rounded-xl bg-white/5"><div className="text-[12px] text-slate-400">Total Purchased</div><div className="text-[22px] font-extrabold text-white">{fmtRs(num(sel.totalPurchases))}</div></div>
            <div className="p-4 rounded-xl bg-white/5"><div className="text-[12px] text-slate-400">Products Supplied</div><div className="text-[13px] text-slate-200 mt-1">RAM, SSD, Displays, Batteries</div></div>
          </div>
          <h4 className="font-bold text-white mt-4 mb-2">Purchase History</h4>
          {((data.purchases ?? []) as any[]).filter((p: any) => p.supplierName === sel.name).map((p: any) => <div key={p.id} className="flex justify-between py-2 border-b border-white/5 text-[13px]"><span className="text-blue-400 font-bold">{p.purchaseId}</span><span className="text-white font-bold">{fmtRs(num(p.total))}</span><Badge s={p.status === "Received" ? "Completed" : "Pending"} /></div>)}
        </Modal>
      )}
    </div>
  );
}

function barcodePattern(code: string) {
  if (!/^\d{13}$/.test(code)) return "";
  const digits = [...code].map(Number);
  const checksum = digits.slice(0,12).reduce((sum,digit,index) => sum+digit*(index%2 ? 3 : 1),0);
  if ((10-checksum%10)%10 !== digits[12]) return "";
  const left = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
  const parity = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];
  const invert = (bits: string) => bits.replace(/[01]/g,(bit) => bit === "1" ? "0" : "1");
  const start = digits.slice(1,7).map((digit,index) => parity[digits[0]][index] === "L" ? left[digit] : [...invert(left[digit])].reverse().join("")).join("");
  return "101"+start+"01010"+digits.slice(7).map((digit) => invert(left[digit])).join("")+"101";
}

export function BarcodeQR() {
  const { data, go } = useApp();
  const products = (data.products ?? []).filter((product) => product.barcode);
  const [tab,setTab] = useState("Scan");
  const [input,setInput] = useState("");
  const [lookup,setLookup] = useState("");
  const [selected,setSelected] = useState(products[0]?.barcode ?? "");
  const [repairId,setRepairId] = useState(data.repairs?.[0]?.id);
  const barcode = barcodePattern(selected);
  const found = products.find((product) => product.barcode === lookup || product.sku === lookup);
  const repair = (data.repairs ?? []).find((record) => record.id === repairId);
  return (
    <div className="animate-fade max-w-[1000px]">
      <SectionTitle title="Barcode & QR Center" sub="Look up product codes and preview repair references" />
      <div className="flex gap-2 flex-wrap mb-4">{["Scan","Generate Barcode","Repair QR","Customer QR"].map((label) => <button key={label} className={tab === label ? "tab-btn active" : "tab-btn"} onClick={() => setTab(label)}>{label}</button>)}</div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-6 space-y-3">
          {tab === "Scan" && <>
            <h2 className="font-bold text-white">Product Barcode Lookup</h2>
            <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setLookup(input.trim()); }}>
              <input required className="input" aria-label="Barcode or SKU" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Enter barcode or SKU" />
              <button className="btn-primary">Lookup</button>
            </form>
            {found && <p className="text-green-300">{found.name} · {found.stock} in stock · {fmtRs(found.sellingPrice)}</p>}
            {lookup && !found && <p role="status" className="text-slate-400">No matching product.</p>}
          </>}
          {tab === "Generate Barcode" && <>
            <Field label="Product"><select className="input" value={selected} onChange={(event) => setSelected(event.target.value)}>{products.map((product) => <option key={product.id} value={product.barcode}>{product.name}</option>)}</select></Field>
            {barcode ? <div className="bg-white rounded-xl p-4 w-fit" aria-label={"EAN-13 "+selected}>
              <div className="flex px-[20px] h-[64px]" aria-hidden>{[...barcode].map((bit,index) => <span key={index} style={{width:2,background:bit === "1" ? "#000" : "#fff"}} />)}</div>
              <div className="text-center text-black font-mono mt-2">{selected}</div>
            </div> : <p className="text-slate-400">Choose a product with a valid EAN-13 code.</p>}
            <button className="btn-primary" disabled={!barcode} onClick={() => window.print()}><Printer size={14} /> Print Barcode</button>
          </>}
          {tab === "Repair QR" && <>
            <Field label="Repair"><select className="input" value={repairId} onChange={(event) => setRepairId(Number(event.target.value))}>{(data.repairs ?? []).map((record) => <option key={record.id} value={record.id}>{record.jobId} · {record.brand} {record.model}</option>)}</select></Field>
            <p className="text-slate-400">Public QR tracking is disabled in this local demo.</p>
            <button className="btn-primary" disabled={!repair} onClick={() => go("repair-detail",repair.id)}>Open repair {repair?.jobId}</button>
          </>}
          {tab === "Customer QR" && <><p className="text-slate-400">Public QR tracking is disabled in this local demo.</p><button className="btn-primary" onClick={() => go("portal")}>Open customer portal</button></>}
        </div>
        <div className="card p-5"><h3 className="font-bold text-white mb-2">Catalog Codes</h3>
          {products.slice(0,8).map((product) => <button className="flex w-full justify-between text-left gap-3 py-2 border-b border-white/5" key={product.id} onClick={() => { setInput(product.barcode); setLookup(product.barcode); setTab("Scan"); }}>
            <span>{product.name}</span><span className="font-mono text-slate-400">{product.barcode}</span>
          </button>)}
        </div>
      </div>
    </div>
  );
}

