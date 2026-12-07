/**
 * Point of Sale — product cards, cart and checkout.
 *
 * Completing a sale writes the sale, its invoice, the payment and the stock
 * movements in one mutation and persists them to MySQL via the store.
 */
import { useMemo, useState } from "react";
import { formatMoney } from "../../utils/format";
import { Badge, Button, Card, Field, Modal, SearchInput, Select, useDebounced } from "../../components/ui";
import { Icon } from "../../components/ui/Icon";
import { PageHeader } from "../../components/layout/AppShell";
import { useDatabase, useStore } from "../../app/store";
import { onHandFor } from "../../domain/calculations";
import { completeSale, type CartLine } from "../../services/salesService";
import type { Sale } from "../../domain/types";

type CartEntry = { productId: string; quantity: number };

export function POSPage() {
  const db = useDatabase();
  const { run, pushToast, actor, can } = useStore();
  const symbol = db.business.currencySymbol;

  const [branchId, setBranchId] = useState<string>(
    actor?.branchId && actor.branchId !== "all" ? actor.branchId : "br-colombo",
  );
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [method, setMethod] = useState<"cash" | "card" | "bank" | "other">("cash");
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const debouncedSearch = useDebounced(search);

  const products = useMemo(
    () =>
      db.products
        .filter((product) => product.isActive)
        .filter((product) => (category === "all" ? true : product.categoryId === category))
        .filter((product) =>
          debouncedSearch.trim()
            ? `${product.name} ${product.sku}`.toLowerCase().includes(debouncedSearch.trim().toLowerCase())
            : true,
        ),
    [db.products, category, debouncedSearch],
  );

  const cartLines = useMemo(
    () =>
      cart.map((entry) => {
        const product = db.products.find((item) => item.id === entry.productId);
        return {
          ...entry,
          name: product?.name ?? entry.productId,
          sku: product?.sku ?? "",
          unitPriceCents: product?.sellingPriceCents ?? 0,
          stock: product ? onHandFor(db, product.id, branchId) : 0,
        };
      }),
    [cart, db.products, db.inventory, branchId],
  );

  const subtotalCents = cartLines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);

  const addToCart = (productId: string) => {
    const product = db.products.find((item) => item.id === productId);
    const stock = product ? onHandFor(db, product.id, branchId) : 0;
    const existing = cart.find((entry) => entry.productId === productId);
    const nextQuantity = (existing?.quantity ?? 0) + 1;
    if (nextQuantity > stock) {
      pushToast("error", `Only ${stock} unit(s) of ${product?.name ?? "this product"} available at this branch.`);
      return;
    }
    setCart((current) =>
      existing
        ? current.map((entry) => (entry.productId === productId ? { ...entry, quantity: nextQuantity } : entry))
        : [...current, { productId, quantity: 1 }],
    );
  };

  const changeQuantity = (productId: string, delta: number) => {
    setCart((current) =>
      current
        .map((entry) => (entry.productId === productId ? { ...entry, quantity: entry.quantity + delta } : entry))
        .filter((entry) => entry.quantity > 0),
    );
  };

  const checkout = async () => {
    if (!actor) return;
    const lines: CartLine[] = cart.map((entry) => ({ productId: entry.productId, quantity: entry.quantity }));
    const result = await run((draft, actor) =>
      completeSale(
        draft,
        { branchId, customerId: customerId || undefined, lines, method },
        actor,
      ),
    );
    if (result.ok) {
      setReceipt(result.value);
      setCart([]);
      setCustomerId("");
      pushToast("success", `Sale ${result.value.number} completed — saved to MySQL.`);
    } else {
      pushToast("error", result.error);
    }
  };

  const canSell = can("pos.sell");

  return (
    <>
      <PageHeader
        title="Point of Sale"
        subtitle="Tap a product card to build the cart, then complete the sale — stock, invoice and payment update together."
      />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.7fr) minmax(300px, 1fr)", gap: 15, alignItems: "start" }}>
        <div>
          <Card className="filter-card">
            <SearchInput value={search} onChange={setSearch} placeholder="Search products by name or SKU…" />
            <Select
              value={category}
              onChange={setCategory}
              options={[
                { value: "all", label: "All categories" },
                ...db.categories.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
            {actor?.branchId === "all" && (
              <Select
                value={branchId}
                onChange={setBranchId}
                options={db.branches.map((branch) => ({ value: branch.id, label: branch.name }))}
              />
            )}
          </Card>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(178px, 1fr))", gap: 12, marginTop: 12 }}>
            {products.map((product) => {
              const stock = onHandFor(db, product.id, branchId);
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToCart(product.id)}
                  disabled={!canSell || stock <= 0}
                  className="card"
                  style={{
                    padding: 13,
                    textAlign: "left",
                    cursor: canSell && stock > 0 ? "pointer" : "not-allowed",
                    border: "1px solid var(--border)",
                    opacity: stock <= 0 ? 0.55 : 1,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                    <div className="product-mini">
                      <Icon name={product.categoryId === "cat-services" ? "tool" : "box"} size={15} />
                    </div>
                    {stock <= 0 ? (
                      <Badge tone="low-stock">Out of stock</Badge>
                    ) : stock <= product.minStock ? (
                      <Badge tone="low-stock">{stock} left</Badge>
                    ) : (
                      <Badge tone="in-stock">{stock} in stock</Badge>
                    )}
                  </div>
                  <strong style={{ display: "block", fontSize: 11, margin: "9px 0 3px", lineHeight: 1.35 }}>{product.name}</strong>
                  <span style={{ color: "var(--muted)", fontSize: 8.5 }}>{product.sku}</span>
                  <div style={{ marginTop: 9, fontSize: 13, fontWeight: 700, color: "#7c3aed" }}>
                    {formatMoney(product.sellingPriceCents, symbol)}
                  </div>
                </button>
              );
            })}
            {products.length === 0 && (
              <div className="card" style={{ padding: 22, textAlign: "center", color: "var(--muted)", gridColumn: "1 / -1" }}>
                No products match this filter.
              </div>
            )}
          </div>
        </div>

        <div className="card" style={{ padding: 17, position: "sticky", top: 92 }}>
          <div className="cart-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0, fontSize: 13 }}>Current sale</h2>
            {cart.length > 0 && (
              <Button kind="ghost" size="sm" onClick={() => setCart([])}>
                Clear
              </Button>
            )}
          </div>

          <div style={{ marginTop: 12 }}>
            {cartLines.length === 0 && (
              <p style={{ color: "var(--muted)", fontSize: 10, lineHeight: 1.7 }}>
                The cart is empty. Click a product card to add it to the sale.
              </p>
            )}
            {cartLines.map((line) => (
              <div key={line.productId} className="stock-row" style={{ gridTemplateColumns: "1fr auto" }}>
                <div>
                  <strong>{line.name}</strong>
                  <span>
                    {formatMoney(line.unitPriceCents, symbol)} × {line.quantity} = {formatMoney(line.unitPriceCents * line.quantity, symbol)}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button type="button" className="icon-btn" style={{ height: 26, width: 26 }} onClick={() => changeQuantity(line.productId, -1)} aria-label="Decrease">
                    <Icon name="minus" size={13} />
                  </button>
                  <strong style={{ fontSize: 11, minWidth: 16, textAlign: "center" }}>{line.quantity}</strong>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 26, width: 26 }}
                    onClick={() => changeQuantity(line.productId, 1)}
                    disabled={line.quantity >= line.stock}
                    aria-label="Increase"
                  >
                    <Icon name="plus" size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 13, paddingTop: 13, borderTop: "1px solid var(--border)" }}>
            <Field label="Customer (optional)">
              <Select
                value={customerId}
                onChange={setCustomerId}
                options={[
                  { value: "", label: "Walk-in customer" },
                  ...db.customers
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((customer) => ({ value: customer.id, label: `${customer.name} (${customer.phone})` })),
                ]}
              />
            </Field>
            <Field label="Payment method">
              <Select
                value={method}
                onChange={(value) => setMethod(value as typeof method)}
                options={db.business.paymentMethods
                  .filter((item) => item.enabled)
                  .map((item) => ({ value: item.id, label: item.label }))}
              />
            </Field>
          </div>

          <div className="register-total" style={{ padding: 13 }}>
            <span>Subtotal</span>
            <strong style={{ fontSize: 18, margin: "6px 0" }}>{formatMoney(subtotalCents, symbol)}</strong>
            <small>{cartLines.reduce((sum, line) => sum + line.quantity, 0)} item(s) · tax {db.business.taxEnabled ? `${db.business.taxRatePercent}%` : "disabled"}</small>
          </div>

          <Button full icon="cart" onClick={checkout} disabled={!canSell || cartLines.length === 0}>
            Complete sale
          </Button>
        </div>
      </div>

      <Modal
        open={receipt !== null}
        title="Sale complete"
        subtitle="The sale, invoice, payment and stock movements have been saved to MySQL."
        onClose={() => setReceipt(null)}
        footer={
          <Button kind="secondary" onClick={() => setReceipt(null)}>
            Close
          </Button>
        }
      >
        {receipt && (
          <div className="review-summary">
            <div>
              <span>Sale</span>
              <strong>{receipt.number}</strong>
            </div>
            <div>
              <span>Customer</span>
              <strong>{receipt.customerName ?? "Walk-in customer"}</strong>
            </div>
            {receipt.items.map((item) => (
              <div key={item.id}>
                <span>{item.name}</span>
                <strong>
                  {item.quantity} × {formatMoney(item.unitPriceCents, symbol)}
                </strong>
              </div>
            ))}
            <div>
              <span>Total paid</span>
              <strong>{formatMoney(receipt.totalCents, symbol)}</strong>
            </div>
            <div>
              <span>Method</span>
              <strong>{receipt.payments.map((payment) => payment.method).join(", ")}</strong>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
