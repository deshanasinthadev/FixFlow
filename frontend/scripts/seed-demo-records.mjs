import * as s from '../src/server/database/schema.ts'
import { cases, customers as names, parts, technicians } from '../../database/demo-data/demo-catalog.mjs'
import { and, eq, gte, like, lt } from 'drizzle-orm'

const cities = ['Colombo','Galle','Kandy','Matara','Kurunegala','Jaffna','Negombo','Badulla','Wattala','Panadura']
const examples = [
  ['DDR3 4GB RAM','RAM',2500], ['DDR4 8GB RAM','RAM',7500], ['256GB SSD','Storage',6500], ['512GB SSD','Storage',10500],
  ['Dell Laptop Charger','Chargers',4500], ['HP Laptop Battery','Batteries',8500], ['USB Keyboard','Accessories',1500],
  ['Wireless Mouse','Accessories',2200], ['HDMI Cable','Cables',1200], ['Laptop Full Service','Services',3500],
  ['Windows Installation','Services',2000], ['Laptop Display Replacement','Services',15000],
]
const variants = {
  'Accessories': ['Bluetooth mouse','USB-C hub','Wireless keyboard','Laptop sleeve','Laptop cooling pad','USB desk microphone','USB Wi-Fi adapter','DisplayPort adapter'],
  'Spare Parts': ['Laptop fan assembly','USB-C charge board','DC jack harness','Keyboard ribbon cable','Hinge pair','USB daughterboard','Speaker assembly','Touchpad module'],
  'RAM': ['DDR3 8GB SO-DIMM','DDR4 16GB SO-DIMM','DDR5 8GB SO-DIMM','DDR5 16GB SO-DIMM','DDR3 4GB desktop','DDR4 8GB desktop','DDR4 32GB kit','DDR5 32GB kit'],
  'Storage': ['240GB SATA SSD','480GB SATA SSD','256GB NVMe SSD','512GB NVMe SSD','1TB NVMe SSD','2TB SATA SSD','USB SSD enclosure','1TB external SSD'],
  'Chargers': ['HP 65W laptop charger','Lenovo 65W USB-C charger','Dell 90W adapter','Acer 45W adapter','ASUS 120W adapter','USB-C 20W adapter','USB-C 30W adapter','USB-C 65W adapter'],
  'Displays': ['14 inch FHD eDP panel','15.6 inch FHD panel','13.3 inch matte panel','iPhone 11 display','iPhone 13 display','Galaxy A52 display','Galaxy A34 display','Redmi Note 12 display'],
  'Batteries': ['Dell Latitude battery','Lenovo ThinkPad battery','ASUS VivoBook battery','Acer Aspire battery','iPhone 11 battery','iPhone 13 battery','Galaxy A52 battery','Redmi Note battery'],
  'Cables': ['USB-C data cable','USB-C 100W cable','DisplayPort cable','Cat6 Ethernet cable','USB-C to Lightning cable','SATA data cable','USB-A printer cable','USB-C to HDMI cable'],
  'Services': ['Cooling system cleaning','SSD migration','RAM upgrade labor','Battery calibration','Data backup','Desktop diagnosis','Wi-Fi troubleshooting','Charging port replacement labor'],
}
const additional = [
  ['USB flash drive 64GB','Storage',2850],['USB flash drive 128GB','Storage',4450],['20W charger with cable','Chargers',3750],
  ['Dell 130W adapter','Chargers',9750],['27 inch FHD monitor','Displays',32750],['Mechanical keyboard','Accessories',8250],
  ['External webcam','Accessories',4950],['USB-C dock','Accessories',12950],['NVMe enclosure','Storage',5950],
  ['RJ45 cable 5m','Cables',1290],['HDMI cable 3m','Cables',1950],['Thermal pad sheet','Spare Parts',1450],
  ['M.2 mount screw kit','Spare Parts',450],['Dell power connector','Spare Parts',2150],['Laptop LCD cable','Spare Parts',3850],
  ['Tablet digitizer installation','Services',5250],
]
const codes = (prefix,index) => prefix + String(index).padStart(4,'0')
const money = (value) => (Math.round(value * 100) / 100).toFixed(2)
const paymentMethods = ['Cash','Card','Bank Transfer','Online Payment']
const expenseTypes = ['Rent','Electricity','Internet','Transport','Parts','Salaries','Marketing','Other']
const supplierLabels = ['Serendib','Kelani','Southern','Dambulla','Central','Pearl','Hill Country','Lanka Loop','Northern','Cinnamon','Matara','Kandyan','Galle','Uva','Negombo']
const addBarcode = (id) => {
  const value = '47926000' + String(id).padStart(4,'0')
  const sum = [...value].reduce((sum,digit,index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0)
  return value + (10 - sum % 10) % 10
}

export async function seedRecords(tx) {
  const now = new Date()
  const day = 86_400_000
  const midpoint = new Date(now)
  midpoint.setHours(0,0,0,0)
  const elapsed = now.valueOf() - midpoint.valueOf()
  const at = (age, n = 0) => new Date(age ? midpoint.valueOf() - age * day + (8 + n % 9) * 3_600_000 :
    midpoint.valueOf() + Math.floor(elapsed * (0.15 + n % 10 * .07)))
  const people = [
    { name: 'Malini Wickremaratne', role: 'Admin' },
    ...technicians.map(([name]) => ({ name, role: 'Technician' })),
    { name: 'Shehan Abeywickrama', role: 'Technician' },
    { name: 'Farzana Razik', role: 'Technician' },
    { name: 'Priya Jayawardena', role: 'Cashier' },
    { name: 'Kamal Senanayake', role: 'Manager' },
    { name: 'Ruwan Mendis', role: 'Inventory Manager' },
  ].map((row,index) => ({ ...row, id:index+1, email:'staff-'+(index+1)+'@example.test', active:index !== 10, createdAt:at(95) }))
  const extraFirstNames = ['Amaya','Chathura','Deepani','Eshan','Fathima','Gayan','Harini','Isuru','Janaki','Kavindu','Lakmini']
  const extraLastNames = ['Senanayake','Perera','Fernando','Dias','de Silva','Peiris','Gunasekara','Silva','Samarasinghe','Mendis','Bandara']
  const contacts = Array.from({ length: 54 }, (_,index) => {
    const name = names[index]?.[0] ?? extraFirstNames[index % 11] + ' ' + extraLastNames[(index * 3 + Math.floor(index / 11)) % 11]
    return { id:index+1, name, phone:'DEMO-'+String(index+1).padStart(4,'0'),
      email:'customer-'+(index+1)+'@example.test', address: names[index]?.[1] ?? cities[index % cities.length],
      repairsCount:0, purchasesCount:0, totalSpent:0, outstanding:0, lastVisit:at(index % 25), createdAt:at(96) }
  })
  const suppliers = supplierLabels.map((name,index) => ({ id:index+1, name:name+' Demo Components', contact:contacts[index].name,
    email:'supplier-'+(index+1)+'@example.test', phone:'SUP-DEMO-'+(index+1), address:cities[index % cities.length],
    totalPurchases:0, outstanding:0, createdAt:at(98), lastPurchase:at(index % 12) }))
  const specs = [...examples,...Object.entries(variants).flatMap(([category,items], group) => items.map((name,index) =>
    [name,category,1500+group*585+index*715])),...additional]
  const items = specs.map(([name,category,price],index) => ({ id:index+1, name, category, sku:codes('DEMO-',index+1),
    barcode:addBarcode(index+1), brand:category==='Services' ? 'FixFlow' : ['Kingston','Dell','Crucial','Logitech','Samsung','Anker','HP'][index%7],
    supplierId:1+index%15, supplierName:suppliers[index%15].name, costPrice:money(category==='Services' ? price*.2 : price*.65),
    sellingPrice:money(price), stock:category==='Services' ? 0 : index>=12 && index%13===0 ? 2 : 20+index%31,
    minStock:category==='Services' ? 0 : 4+index%6, warrantyPeriod:category==='Services' ? '3 Months' : index%4===0 ? '1 Year' : '6 Months',
    description:'Synthetic demonstration catalogue item', createdAt:at(95) }))
  const stockItems = items.filter((item)=>item.category!=='Services')
  const movements = []
  const changeStock = (item, qty, type, reference, date, user='Malini Wickremaratne') => {
    if (item.stock + qty < 0) throw new Error('Negative fixture stock for '+item.sku)
    item.stock += qty
    movements.push({ productId:item.id, productName:item.name, qty,type,reference,user,createdAt:date })
  }
  for (const item of stockItems) movements.push({ productId:item.id, productName:item.name,
    qty:item.stock,type:'Opening',reference:item.sku,user:people[0].name,createdAt:at(94) })

  const repairs=[], devices=[], repairParts=[], activity=[], quotations=[], invoices=[], payments=[], returns=[], purchases=[],
    notifications=[], messages=[], audits=[], warranties=[], claims=[]
  const invoice = (customer, type, lines, data) => {
    const id = invoices.length + 1
    const subtotal = lines.reduce((total,line)=>total+line.qty*line.price,0)
    const discount = data.discount ?? 0
    const total = subtotal - discount
    const paid = Math.round(total * data.fraction*100)/100
    const balance = total-paid
    const method = paymentMethods[id % paymentMethods.length]
    const row = { id,invoiceNo:codes('INV-D',id),customerId:customer.id,customerName:customer.name,repairId:data.repairId ?? null,
      type,items:lines,subtotal:money(subtotal),discount:money(discount),tax:'0',total:money(total),paid:money(paid),
      balance:money(balance),status:balance===0?'Paid':paid?'Partial':'Pending',paymentMethod:method,date:data.date }
    invoices.push(row)
    if (paid) payments.push({ paymentId:codes('PAY-D',payments.length+1),invoiceId:id,invoiceNo:row.invoiceNo,
      customerId:customer.id,customerName:customer.name,amount:money(paid),method,status:'Completed',date:data.date })
    customer.totalSpent += paid
    customer.outstanding += balance
    return row
  }
  const line = (item,qty=1) => ({ id:item.id, productId:item.id,name:item.name,qty,price:Number(item.sellingPrice),cost:Number(item.costPrice) })
  for (let index=0; index<36; index++) {
    const supplier=suppliers[index%suppliers.length], item=stockItems[(index*5+4)%stockItems.length]
    const qty=10+index%12, unit=Number(item.costPrice), total=qty*unit
    const status=index%6===5?'Ordered':'Received'
    const row={purchaseId:codes('PO-D',index+1),supplierId:supplier.id,supplierName:supplier.name,
      items:[{...line(item,qty),price:unit}],total:money(total),paymentStatus:index%3?'Paid':'Pending',status,date:at(index<4?0:Math.min(90,index*3),index)}
    purchases.push(row)
    if(status==='Received') {
      changeStock(item,qty,'Purchase',row.purchaseId,row.date)
      supplier.totalPurchases+=total
      if(row.paymentStatus==='Pending')supplier.outstanding+=total
    }
  }
  const statuses=['Received','Diagnosing','Quoted','Approved','Repairing','Testing','Ready','Delivered']
  for (let index=0; index<84; index++) {
    const id=index+1, customer=contacts[index%contacts.length], tech=people[1+index%10]
    const [category,brand,model,fault,symptoms,recommendation,labour]=cases[index%cases.length]
    const type={laptop:'Laptop',desktop:'Desktop',mobile:'Phone',tablet:'Tablet'}[category] ?? 'Other'
    const serial=codes('DEMO-SN-',id), issue=symptoms[index%symptoms.length], date=at(index<6?0:Math.min(90,index+6),index)
    const status=index>=44?'Delivered':statuses[index%statuses.length]
    const dueDate=new Date(date.valueOf()+day*(5+index%7))
    const item=items[1+index%8], fitted=index%3!==0 && !['Received','Diagnosing','Quoted'].includes(status)
    const partsCost=fitted?Number(item.sellingPrice):0
    const labourRs=labour || 2500
    const history={id,jobId:codes('FF-D',id),customerId:customer.id,customerName:customer.name,customerPhone:customer.phone,
      deviceType:type,brand,model,serial,issue,condition:'Normal wear',accessories:index%2?'Charger':'Device only',
      priority:['Medium','High','Low','Urgent'][index%4],status,technicianId:tech.id,technicianName:tech.name,
      labourCost:money(labourRs),partsCost:money(partsCost),discount:'0',estimatedTotal:money(labourRs+partsCost),
      diagnosis:status==='Received'?null:fault+' — '+recommendation,dueDate,createdAt:date,updatedAt:date}
    repairs.push(history)
    devices.push({id,customerId:customer.id,type,brand,model,serial,createdAt:date})
    activity.push({repairId:id,action:'Repair received',description:issue,user:people[0].name,createdAt:date})
    activity.push({repairId:id,action:'Status updated',description:status,user:tech.name,createdAt:date})
    customer.repairsCount++
    if(status==='Delivered') tech.completedJobs=(tech.completedJobs??0)+1
    else tech.activeJobs=(tech.activeJobs??0)+1
    if(fitted) {
      repairParts.push({repairId:id,productId:item.id,productName:item.name,qty:1,cost:item.costPrice,price:item.sellingPrice,warranty:item.warrantyPeriod})
      changeStock(item,-1,'Repair Usage',history.jobId,date,tech.name)
    }
    if(index<56) quotations.push({quoteId:codes('QT-D',id),customerId:customer.id,customerName:customer.name,repairId:id,
      deviceInfo:brand+' '+model,problem:issue,items:fitted?[line(item)]:[],labour:money(labourRs),total:money(partsCost+labourRs),
      status:['Draft','Sent','Approved','Declined'][index%4],validUntil:dueDate,createdAt:date})
    if (status==='Delivered' || (index<6 && index%2===0)) {
      const billedAt=index<6?date:new Date(date.valueOf()+day*2)
      invoice(customer,'Repair',[{name:'Bench labour',qty:1,price:labourRs,cost:0},...(fitted?[line(item)]:[])],
        { repairId:id,fraction:[1,1,.5,0][index%4],date:billedAt })
    }
    notifications.push({title:'Repair '+status.toLowerCase(),message:history.jobId+' · '+brand+' '+model,type:'repair',isRead:index%3===0,date})
    for(let i=0;i<2;i++) messages.push({customerId:customer.id,customerName:customer.name,channel:'Internal',
      subject:history.jobId,body:i===0?issue:'Current workshop status is '+status.toLowerCase()+'.',status:'Demo only',date})
    audits.push({user:tech.name,action:'Updated repair',module:'Repairs',description:history.jobId+' · '+status,date})
  }
  for(let index=0;index<68;index++) {
    const customer=contacts[(index*5)%contacts.length], item=stockItems[(index*7+1)%stockItems.length], qty=1+index%2
    const date=at(index<7?0:(index<20?index-6:Math.min(90,index+8)),index)
    const row=invoice(customer,'Sale',[line(item,qty)],{fraction:1,date,discount:index%8===0?250:0})
    changeStock(item,-qty,'Sale',row.invoiceNo,date)
    customer.purchasesCount++
    notifications.push({title:'Simulated payment recorded',message:row.invoiceNo+' · Rs. '+row.total,type:'payment',isRead:index%3===0,date})
    audits.push({user:people[0].name,action:'Recorded demo sale',module:'POS',description:row.invoiceNo,date})
    if(index>=12 && index<30) {
      const returnId=codes('RTN-D',returns.length+1), refundDate=new Date(date.valueOf()+day)
      row.status='Refunded'
      changeStock(item,qty,'Return',returnId,refundDate)
      returns.push({returnId,invoiceId:row.id,invoiceNo:row.invoiceNo,customerId:customer.id,customerName:customer.name,
        type:'Product Return',items:row.items,reason:'Unopened item returned',condition:'Good',refundAmount:row.total,method:row.paymentMethod,date:refundDate})
    }
  }
  for(const [index,row] of invoices.filter((entry)=>entry.status!=='Refunded').slice(0,46).entries()) {
    const id=index+1, startDate=row.date, expiryDate=new Date(startDate.valueOf()+day*(index%8===0?30:180))
    warranties.push({id,warrantyId:codes('WRT-D',id),invoiceId:row.id,invoiceNo:row.invoiceNo,customerId:row.customerId,
      customerName:row.customerName,productName:row.items.at(-1).name,deviceInfo:row.type,period:index%8===0?'1 Month':'6 Months',
      startDate,expiryDate,status:expiryDate<now?'Expired':'Active'})
    if(index<14) claims.push({claimId:codes('CLM-D',id),warrantyId:id,customerId:row.customerId,customerName:row.customerName,
      issue:'Customer requested a follow-up functional check',diagnosis:'Review against intake and service notes',status:['Submitted','Under Review','Approved','Resolved'][index%4],date:at(index%6,index)})
  }
  const expenses=Array.from({length:64},(_,index)=>({expenseId:codes('EXP-D',index+1),category:expenseTypes[index%expenseTypes.length],
    description:['Workshop rent','Utility reading','Branch broadband','Courier fee','Bench supplies','Workshop payroll','Service catalogue print','Cleaning supplies'][index%8],
    amount:money(900+index%13*230),method:paymentMethods[index%4],addedBy:people[0].name,date:at(index<5?0:Math.min(90,index+5),index)}))
  for(const [table,rows] of [[s.users,people],[s.customers,contacts.map((c)=>({...c,totalSpent:money(c.totalSpent),outstanding:money(c.outstanding)}))],
    [s.suppliers,suppliers.map((p)=>({...p,totalPurchases:money(p.totalPurchases),outstanding:money(p.outstanding)}))],[s.products,items],
    [s.devices,devices],[s.repairs,repairs],[s.repairParts,repairParts],[s.repairActivity,activity],[s.quotations,quotations],
    [s.stockMovements,movements.sort((a,b)=>a.createdAt-b.createdAt)],[s.purchases,purchases],[s.invoices,invoices],[s.payments,payments],
    [s.expenses,expenses],[s.warranties,warranties],[s.warrantyClaims,claims],[s.returns,returns],[s.messages,messages],
    [s.notifications,notifications],[s.auditLogs,audits]]) await tx.insert(table).values(rows)

  const ml = new URL(process.env.FIXFLOW_ML_URL || 'http://127.0.0.1:4191')
  if(ml.hostname!=='127.0.0.1' || ml.protocol!=='http:') throw new Error('Use the existing loopback Python model service.')
  const diagnostics=[]
  for(const row of repairs.slice(0,54)) {
    const category={Laptop:'laptop',Desktop:'desktop',Phone:'mobile',Tablet:'tablet'}[row.deviceType] ?? 'other'
    const reply=await fetch(new URL('/predict',ml),{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(5000),
      body:JSON.stringify({category,brand:row.brand,model:row.model,symptoms:row.issue})})
    if(!reply.ok) throw new Error('Python diagnosis was unavailable during seeding.')
    diagnostics.push({repairId:row.id,symptoms:row.issue,result:{ ...await reply.json(), source:'demo_replay' },date:row.createdAt})
  }
  await tx.insert(s.aiDiagnostics).values(diagnostics)
  await tx.insert(s.aiConversations).values(repairs.slice(0,32).map((row)=>({title:'Repair review '+row.jobId,
    turns:[{role:'user',text:'Show the status of '+row.jobId},{role:'assistant',text:row.brand+' '+row.model+' · '+row.status}],date:row.updatedAt})))
}

export async function seedMissingRepairStatus(tx, now) {
  const existing = await tx.select({ id: s.repairs.id }).from(s.repairs).where(eq(s.repairs.status, 'Cancelled')).limit(1)
  if (existing.length) return
  const examples = await tx.select({
    customerId: s.customers.id, customerName: s.customers.name, customerPhone: s.customers.phone,
    deviceType: s.devices.type, brand: s.devices.brand, model: s.devices.model, serial: s.devices.serial,
  }).from(s.devices).innerJoin(s.customers, eq(s.customers.id, s.devices.customerId))
    .where(like(s.devices.serial, 'DEMO-SN-%')).orderBy(s.devices.id).limit(2)
  for (const [index, device] of examples.entries()) {
    const createdAt = new Date(now.valueOf() - (index + 1) * 86_400_000)
    const jobId = 'FF-DEMO-CANCEL-' + (index + 1)
    const [{ id }] = await tx.insert(s.repairs).values({
      ...device, jobId, status: 'Cancelled', issue: 'Customer withdrew the intake before parts were fitted.',
      condition: 'Normal wear', priority: 'Medium', createdAt, updatedAt: createdAt,
    }).$returningId()
    await tx.insert(s.repairActivity).values([
      { repairId: id, action: 'Repair received', user: 'Demo counter', description: 'Synthetic intake', createdAt },
      { repairId: id, action: 'Repair cancelled', user: 'Demo counter', description: 'No parts or payments recorded.', createdAt },
    ])
  }
}

// Match the dashboard's Asia/Colombo reporting day while keeping existing dates.
export async function seedRecentActivity(tx, now) {
  const day = 86_400_000
  const sriLankaOffset = 19_800_000
  const from = new Date(Math.floor((now.valueOf() + sriLankaOffset) / day) * day - sriLankaOffset)
  const until = new Date(from.valueOf() + day)
  const key = new Date(from.valueOf() + sriLankaOffset).toISOString().slice(0, 10)
  const [sale] = await tx.select({ id: s.invoices.id }).from(s.invoices)
    .where(and(eq(s.invoices.type, 'Sale'), gte(s.invoices.date, from), lt(s.invoices.date, until))).limit(1)
  if (!sale) {
    const sku = 'DEMO-DAILY-SERVICE'
    const [service] = await tx.select().from(s.products).where(eq(s.products.sku, sku))
    const [newService] = service ? [] : await tx.insert(s.products).values({
      name: 'Workshop training inspection', sku, barcode: 'DEMO-SVC-INSPECTION', category: 'Services',
      costPrice: '0', sellingPrice: '4250.00', stock: 0, minStock: 0, description: 'Synthetic bench inspection service.',
    }).$returningId()
    const productId = service?.id ?? newService.id
    const amount = '4250.00'
    const invoiceNo = 'INV-DEMO-' + key
    const [{ id }] = await tx.insert(s.invoices).values({
      invoiceNo, customerName: 'Walk-in Customer', type: 'Sale', status: 'Paid', date: now,
      items: [{ productId, name: 'Workshop training inspection', qty: 1, price: Number(amount), cost: 0 }],
      subtotal: amount, total: amount, paid: amount, paymentMethod: 'Cash',
    }).$returningId()
    await tx.insert(s.payments).values({ paymentId: 'PAY-DEMO-' + key, invoiceId: id, invoiceNo,
      customerName: 'Walk-in Customer', amount, method: 'Cash', status: 'Completed', date: now })
    await tx.insert(s.auditLogs).values({ user: 'Demo counter', action: 'Recorded synthetic inspection', module: 'POS', description: invoiceNo, date: now })
  }
  const [expense] = await tx.select({ id: s.expenses.id }).from(s.expenses)
    .where(and(gte(s.expenses.date, from), lt(s.expenses.date, until))).limit(1)
  if (!expense) await tx.insert(s.expenses).values({ expenseId: 'EXP-DEMO-' + key, category: 'Parts',
    description: 'Synthetic inspection supplies', amount: '1150.00', method: 'Cash', addedBy: 'Demo counter', date: now })
}
