/** Settings page — business settings + demo-data maintenance. */
import { useDatabase } from "../app/store";
import { RecordsView } from "../components/RecordsView";

export function SettingsPage() {
  const db = useDatabase();
  return (
    <RecordsView
      title="Settings"
      subtitle="Business profile, numbering and warranty defaults used across every document."
      columns={[
        { key: "setting", header: "Setting", render: (row) => <strong>{row.setting}</strong> },
        { key: "value", header: "Value", render: (row) => row.value },
      ]}
      rows={[
        { setting: "Business name", value: db.business.name },
        { setting: "Tagline", value: db.business.tagline },
        { setting: "Address", value: db.business.address },
        { setting: "Phone", value: db.business.phone },
        { setting: "Email", value: db.business.email },
        { setting: "Registration no", value: db.business.registrationNo },
        { setting: "Currency", value: `${db.business.currency} (${db.business.currencySymbol})` },
        { setting: "Locale / timezone", value: `${db.business.locale} · ${db.business.timezone}` },
        { setting: "Tax", value: db.business.taxEnabled ? `${db.business.taxLabel} ${db.business.taxRatePercent}%` : "Disabled" },
        {
          setting: "Default warranty",
          value: `Repairs ${db.business.defaultWarranty.repairMonths} months · products ${db.business.defaultWarranty.productMonths} months · parts ${db.business.defaultWarranty.partMonths} months`,
        },
        {
          setting: "Document numbering",
          value: Object.entries(db.business.numbering)
            .map(([key, prefix]) => `${key}: ${prefix}-YYYY-######`)
            .join(" · "),
        },
        {
          setting: "Payment methods",
          value: db.business.paymentMethods
            .filter((method) => method.enabled)
            .map((method) => method.label)
            .join(", "),
        },
        { setting: "Receipt footer", value: db.business.receiptFooter },
      ]}
      rowKey={(row) => row.setting}
    />
  );
}
