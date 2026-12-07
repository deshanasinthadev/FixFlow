"use client";
import React, { useState } from "react";
import { useApp } from "@/lib/workspace-provider";
import { Badge, SectionTitle, Field, Progress, Empty } from "./SharedControls";
import { fmtRs, num, timeAgo } from "@/lib/utils";
import { Check } from "lucide-react";

export function Staff() {
  const { data } = useApp();
  const techs: any[] = (data.users ?? []).filter((u: any) => u.role === "Technician");
  const rows = techs.length ? techs : [
    { name: "Nimal Perera", completedJobs: 142, activeJobs: 6, revenue: "286500", rating: "4.8" },
    { name: "Sanduni Silva", completedJobs: 118, activeJobs: 5, revenue: "231200", rating: "4.7" },
    { name: "Kasun Bandara", completedJobs: 96, activeJobs: 4, revenue: "198400", rating: "4.6" },
  ];
  return (
    <div className="animate-fade">
      <SectionTitle title="Staff Performance" sub="Completed jobs, speed, revenue & quality" />
      <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="tbl w-full min-w-[820px]">
        <thead><tr><th>Technician</th><th>Active</th><th>Completed</th><th>Avg Repair Time</th><th>Revenue</th><th>Warranty Returns</th><th>Rating</th></tr></thead>
        <tbody>{rows.map((t: any, i: number) => (
          <tr key={i}><td><div className="flex items-center gap-2.5"><div className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-white text-[13px]" style={{ background: "linear-gradient(135deg,#2f7bff,#8b5cf6)" }}>{t.name?.[0]}</div><span className="font-bold text-white">{t.name}</span></div></td>
            <td className="font-bold text-blue-400">{t.activeJobs ?? 5}</td><td className="font-bold text-green-400">{t.completedJobs ?? 100}</td><td className="text-slate-300">{["2.1 days", "2.4 days", "2.8 days"][i % 3]}</td><td className="font-bold text-white">{fmtRs(num(t.revenue))}</td><td className="text-slate-400">{[2, 1, 3][i % 3]}</td><td className="text-amber-300">⭐ {t.rating ?? 4.7}</td></tr>
        ))}</tbody>
      </table></div></div>
      <div className="grid md:grid-cols-3 gap-3 mt-4">
        {rows.map((t: any, i: number) => (
          <div key={i} className="card p-5">
            <div className="font-bold text-white">{t.name}</div>
            <div className="text-[12px] text-slate-400 mb-2">Completion rate</div>
            <Progress pct={85 + (i * 4)} color="#22c55e" />
            <div className="text-[12px] text-slate-400 mt-3 mb-2">Revenue contribution</div>
            <Progress pct={70 - i * 8} color="#2f7bff" />
          </div>
        ))}
      </div>
      <p className="text-[12px] text-slate-500 mt-3">Ratings are informational only and shown alongside workload and quality metrics.</p>
    </div>
  );
}

export function Settings() {
  const { data } = useApp();
  const sections = ["Business", "Invoice & Tax", "Payments", "Warranty Rules", "Roles", "Security", "Backup"];
  const [section, setSection] = useState(sections[0]);
  return (
    <div className="animate-fade">
      <SectionTitle title="Settings" sub="Local demonstration workspace" />
      <div className="flex gap-2 flex-wrap mb-4">
        {sections.map((label) => <button key={label} className={section === label ? "tab-btn active" : "tab-btn"} onClick={() => setSection(label)}>{label}</button>)}
      </div>
      <div className="card p-5 max-w-[720px] text-slate-200 space-y-3">
        {section === "Business" && <><h2 className="text-white font-bold">FixFlow University Demo</h2><p>Colombo, Sri Lanka · Asia/Colombo · LKR</p><p>{(data.customers ?? []).length} sample customers and {(data.users ?? []).length} demo staff accounts</p></>}
        {section === "Invoice & Tax" && <><h2 className="text-white font-bold">Invoice settings</h2><p>Invoice prefix INV-. Enter tax per transaction at checkout.</p></>}
        {section === "Payments" && <><h2 className="text-white font-bold">Simulated payments</h2><p>Cash, card, bank transfer and online payment are recorded in the local ledger. External payments are disabled.</p></>}
        {section === "Warranty Rules" && <><h2 className="text-white font-bold">Warranty terms</h2><p>Choose a term when issuing a warranty. Each product also carries its own term in Inventory.</p></>}
        {section === "Roles" && <><h2 className="text-white font-bold">Demo roles</h2><ul>{[...new Set((data.users ?? []).map((member) => member.role))].map((role) => <li key={role}>{role}</li>)}</ul></>}
        {section === "Security" && <><h2 className="text-white font-bold">Local access</h2><p>The demo is bound to this computer. It uses role selection and an isolated synthetic database.</p></>}
        {section === "Backup" && <><h2 className="text-white font-bold">Demo data export</h2><p>Download the current records as JSON.</p><button className="btn-primary" onClick={() => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
          const link = document.createElement("a");
          link.href = url;
          link.download = "fixflow-demo-records.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(url),1000);
        }}>Download JSON</button></>}
      </div>
    </div>
  );
}


export function Audit() {
  const { data } = useApp();
  const list: any[] = data.auditLogs ?? [];
  return (
    <div className="animate-fade">
      <SectionTitle title="Audit Log" sub="Every action across every module" />
      <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="tbl w-full min-w-[760px]">
        <thead><tr><th>Date</th><th>User</th><th>Action</th><th>Module</th><th>Description</th></tr></thead>
        <tbody>{list.map((a: any) => <tr key={a.id}><td className="text-slate-400 text-[12px]">{timeAgo(a.date)}</td><td className="font-bold text-white">{a.user}</td><td className="text-slate-200">{a.action}</td><td><Badge s="Received" /></td><td className="text-slate-400">{a.description}</td></tr>)}</tbody>
      </table></div>{list.length === 0 && <Empty title="No audit entries" />}</div>
    </div>
  );
}

export function Portal() {
  const { data, go } = useApp();
  const customers = data.customers ?? [];
  const [selection, setSelection] = useState<number | null>(null);
  const customer = customers.find((record) => record.id === selection)
    ?? customers.find((record) => (data.repairs ?? []).some((repair) => repair.customerId === record.id)
      && (data.invoices ?? []).some((invoice) => invoice.customerId === record.id)
      && (data.warranties ?? []).some((warranty) => warranty.customerId === record.id))
    ?? customers[0];
  const repairs = (data.repairs ?? []).filter((repair) => repair.customerId === customer?.id);
  const r = repairs.find((repair) => !["Delivered","Cancelled"].includes(repair.status)) ?? repairs[0];
  const steps = ["Received", "Diagnosing", "Quoted", "Approved", "Repairing", "Testing", "Ready", "Delivered"];
  const idx = steps.indexOf(r?.status);
  const invoices = (data.invoices ?? []).filter((invoice) => invoice.customerId === customer?.id);
  const warranties = (data.warranties ?? []).filter((warranty) => warranty.customerId === customer?.id);
  return (
    <div className="animate-fade max-w-[560px] mx-auto">
      <div className="card p-6 text-center" style={{ background: "linear-gradient(160deg,#141b42,#1c1447)" }}>
        <div className="text-[14px] text-slate-400">FixFlow Customer Portal</div>
        <h1 className="text-[24px] font-extrabold text-white mt-1">{customer?.name ?? "Customer Portal"}</h1>
        <label className="block mt-3 text-sm text-slate-300">Demo customer
          <select className="input mt-1" value={customer?.id ?? ""} onChange={(e) => setSelection(Number(e.target.value))}>
            {customers.map((record) => <option key={record.id} value={record.id}>{record.name}</option>)}
          </select>
        </label>
      </div>
      {r && <div className="card p-6 mt-3">
        <div className="text-[12px] font-bold text-slate-400 uppercase tracking-wider">Latest Repair</div>
        <div className="text-[18px] font-extrabold text-white mt-1">{r.brand} {r.model}</div>
        <div className="text-[13px] text-blue-400 font-bold">Job #{r.jobId} • {r.status}</div>
        <div className="mt-4 space-y-0">
          {steps.map((s, i) => (
            <div key={s} className="flex gap-3">
              <div className="flex flex-col items-center"><div className="timeline-dot" style={i < idx ? { background: "#22c55e", color: "white" } : i === idx ? { background: "#2f7bff", color: "white" } : { background: "rgba(148,163,184,0.12)", color: "#64748b" }}>{i < idx ? "✓" : i === idx ? "●" : "○"}</div>{i < steps.length - 1 && <div className="w-[2px] h-6" style={{ background: i < idx ? "#22c55e" : "rgba(148,163,184,0.15)" }} />}</div>
              <div className={`text-[14px] font-semibold ${i <= idx ? "text-white" : "text-slate-500"}`}>{s}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 p-3 rounded-xl text-[13px] text-slate-300" style={{ background: "rgba(47,123,255,0.07)" }}>📅 Due date <span className="font-bold text-white">{r.dueDate ? new Date(r.dueDate).toLocaleDateString("en-LK",{timeZone:"Asia/Colombo"}) : "Pending"}</span> • {fmtRs(num(r.estimatedTotal))}</div>
        <div className="flex gap-2 mt-3"><button className="btn-primary flex-1 justify-center" onClick={() => go("repair-detail", r.id)}>View Details</button><button className="btn-ghost flex-1 justify-center" onClick={() => go("messages",customer.id)}>Contact Shop</button></div>
      </div>}
      <div className="card p-5 mt-3"><h3 className="font-bold text-white mb-2">🧾 My Invoices</h3>{invoices.map((i: any) => <div key={i.id} className="flex justify-between py-2 border-b border-white/5 text-[13px]"><span className="font-bold text-white">{i.invoiceNo}</span><span className="text-slate-300">{fmtRs(num(i.total))}</span><Badge s={i.status} /></div>)}{invoices.length === 0 && <div className="text-slate-500 text-[13px]">No invoices.</div>}</div>
      <div className="card p-5 mt-3"><h3 className="font-bold text-white mb-2">🛡 My Warranties</h3>{warranties.map((w: any) => <div key={w.id} className="flex justify-between py-2 border-b border-white/5 text-[13px]"><span className="font-bold text-white">{w.productName}</span><Badge s={w.status} /></div>)}{warranties.length === 0 && <div className="text-slate-500 text-[13px]">No warranties.</div>}</div>
      <div className="card p-5 mt-3"><h3 className="font-bold text-white mb-2">📜 Repair History</h3>{repairs.map((x: any) => <div key={x.id} className="flex justify-between py-2 border-b border-white/5 text-[13px]"><span className="font-bold text-blue-400">{x.jobId}</span><span className="text-slate-400">{x.brand} {x.model}</span><Badge s={x.status} /></div>)}</div>
    </div>
  );
}
