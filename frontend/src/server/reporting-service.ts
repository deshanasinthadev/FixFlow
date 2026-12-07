import { db } from "./database";
import * as s from "./database/schema";

const day = 86_400_000;
export const sriLankaDay = (date: Date) => new Date(date.valueOf() + 19_800_000).toISOString().slice(0,10);
const asDay = (date: Date | null) => date ? sriLankaDay(date) : "";
const n = (value: unknown) => Number(value ?? 0) || 0;
type Line = {name: string; productId?: number; id?: number; qty: number; price: number; cost?: number};
export const lines = (items: unknown): Line[] => Array.isArray(items) ? items : [];
export const isActive = (status: string | null) => !["Delivered","Cancelled"].includes(status ?? "");
export const overview = () => Promise.all([
  db.select().from(s.repairs),db.select().from(s.invoices),db.select().from(s.products),
  db.select().from(s.expenses),db.select().from(s.customers),db.select().from(s.payments),
  db.select().from(s.warranties),db.select().from(s.quotations),db.select().from(s.returns),db.select().from(s.users),
]);

type Data = Awaited<ReturnType<typeof overview>>;
export function finance(data: Data, range: string, now: Date = new Date()) {
  const today = sriLankaDay(now);
  const midnight = new Date(today + "T00:00:00Z");
  const week = new Date(midnight.valueOf() - ((midnight.getUTCDay()+6)%7)*day).toISOString().slice(0,10);
  const start = range==="today"?today:range==="week"?week:range==="year"?today.slice(0,4)+"-01-01":today.slice(0,7)+"-01";
  const included = (date: Date | null) => asDay(date)>=start && asDay(date)<=today;
  const invoices=data[1].filter((row)=>included(row.date));
  const expenses=data[3].filter((row)=>included(row.date));
  const refunds=data[8].filter((row)=>included(row.date));
  const totals = (orders: typeof invoices, costs: typeof expenses, credits: typeof refunds) => {
    const repairRevenue=orders.filter((row)=>row.type==="Repair").reduce((sum,row)=>sum+n(row.total)-n(row.tax),0);
    const retailRevenue=orders.filter((row)=>row.type==="Sale").reduce((sum,row)=>sum+n(row.total)-n(row.tax),0);
    const refunded=credits.reduce((sum,row)=>sum+n(row.refundAmount),0);
    const cogs=orders.reduce((sum,row)=>sum+lines(row.items).reduce((total,line)=>total+n(line.cost)*line.qty,0),0)-
      credits.filter((row)=>row.condition?.startsWith("Good"))
        .reduce((sum,row)=>sum+lines(row.items).reduce((total,line)=>total+n(line.cost)*line.qty,0),0);
    const expenses=costs.reduce((sum,row)=>sum+n(row.amount),0);
    const revenue=repairRevenue+retailRevenue-refunded;
    return { revenue, expenses, cogs, profit:revenue-cogs-expenses, refunds:refunded, repairRevenue, retailRevenue,
      saleCount:orders.filter((row)=>row.type==="Sale").length, invoiceCount:orders.length };
  };
  const clock = (date: Date | null) => !date ? "" : range==="year" ? asDay(date).slice(0,7) :
    range==="today" ? String(new Date(date.valueOf()+19_800_000).getUTCHours()).padStart(2,"0")+":00" : asDay(date);
  const keys = new Set<string>();
  if (range==="today") {
    for(let hour=0;hour<24;hour++) keys.add(String(hour).padStart(2,"0")+":00");
  } else {
    for(let value=Date.parse(start);value<=midnight.valueOf();value+=day) {
      const date=new Date(value).toISOString().slice(0,10);
      keys.add(range==="year"?date.slice(0,7):date);
    }
  }
  return { start,today,totals:totals(invoices,expenses,refunds),
    series:[...keys].map((key)=>({name:key,...totals(invoices.filter((row)=>clock(row.date)===key),
      expenses.filter((row)=>clock(row.date)===key),refunds.filter((row)=>clock(row.date)===key))})) };
}

export function topProducts(data: Data, start: string, end: string) {
  const records = new Map<number,{id:number;name:string;sold:number}>();
  for (const sale of data[1]) {
    if (sale.type!=="Sale" || sale.status==="Refunded" || asDay(sale.date)<start || asDay(sale.date)>end) continue;
    for (const item of lines(sale.items)) {
      const id=item.productId ?? item.id;
      if (!id || !data[2].some((p)=>p.id===id && p.category!=="Services")) continue;
      const record=records.get(id) ?? {id,name:item.name,sold:0};
      record.sold+=item.qty;
      records.set(id,record);
    }
  }
  return [...records.values()].sort((a,b)=>b.sold-a.sold || a.name.localeCompare(b.name));
}
