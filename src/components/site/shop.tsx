"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable, Paged } from "@/components/blocks/loadable";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { StockImage } from "@/components/ui/stock-image";
import * as checkout from "@/data/public/checkout";
import * as api from "@/data/public/shop";
import { addToCart, clearCart, setQuantity, useCart } from "@/lib/cart";
import { formatDate, formatRWF } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Container, EmptyState, FiltersDrawer, Hero, PriceTag, ProductCard, SearchBar, Section, grid, type Filter } from "./primitives";
import { PAY_FIELDS } from "./tickets";

function ProductList({ filters }: { filters: api.ProductFilters }) {
  return (
    <Paged queryKey={["public", "products", filters]} load={(cursor) => api.products({ ...filters, cursor })} empty={{ title: "No products found", description: "Try another category or search." }}>
      {(items) => (
        <div className={cn(grid, "lg:grid-cols-4")}>
          {items.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      )}
    </Paged>
  );
}

const useCategories = () => useQuery({ queryKey: ["public", "categories"], queryFn: api.categories });

export function ShopHome() {
  const t = useT();
  const cats = useCategories();
  return (
    <>
      <Hero accent="shop" eyebrow="Shop" title="Order today, delivered to your door." lead="Pay with mobile money. Collect in person if you prefer.">
        <SearchBar action="/shop/products" placeholder="Search products" />
      </Hero>
      {cats.data?.length ? (
        <Section title="Categories">
          <div className="flex flex-wrap gap-3">
            {cats.data.map((c) => (
              <Button asChild key={c.category} variant="outline" size="lg">
                <Link href={`/shop/products?category=${encodeURIComponent(c.category)}`} className="capitalize">{c.category}</Link>
              </Button>
            ))}
          </div>
        </Section>
      ) : null}
      <Section title="In the shop" action={<Button asChild variant="link"><Link href="/shop/products">{t("All products")}</Link></Button>}>
        <ProductList filters={{ limit: 8 }} />
      </Section>
    </>
  );
}

/** The catalogue filters by category and text; it has no price or sort parameters yet. */
export function ShopSearch() {
  const values = Object.fromEntries(useSearchParams());
  const cats = useCategories();
  const filters: Filter[] = [{ name: "category", label: "Category", options: (cats.data ?? []).map((c) => c.category) }];
  return (
    <Section title="Products" action={<FiltersDrawer key={cats.data?.length} path="/shop/products" filters={filters} values={values} />}>
      <div className="mb-6">
        <SearchBar key={values.q} action="/shop/products" placeholder="Search products" defaultValue={values.q} />
      </div>
      <ProductList filters={values} />
    </Section>
  );
}

export function ProductPage() {
  const t = useT();
  const { slug } = useParams<{ slug: string }>();
  const q = useQuery({ queryKey: ["public", "product", slug], queryFn: () => api.product(slug) });
  const [picked, setPicked] = useState<string>();
  // Gallery, text and reviews; the page still sells without them.
  const more = useQuery({ queryKey: ["public", "product-details", slug], queryFn: () => api.details(slug) });
  const zones = useQuery({ queryKey: ["public", "zones"], queryFn: api.zones });
  const [shown, setShown] = useState(0);
  const d = more.data;
  return (
    <Container className="py-10">
      <Loadable q={q}>
        {(p) => {
          const variant = p.variants.find((v) => v.id === picked) ?? p.variants.find((v) => v.inStock) ?? p.variants[0];
          return (
            <div className="grid gap-8 lg:grid-cols-2">
              <div className="space-y-2">
                <StockImage src={d?.images[shown] ?? p.image} alt={p.name} ratio="1/1" className="rounded-card" priority />
                {d && d.images.length > 1 ? (
                  <div role="group" aria-label={t("Photos")} className="flex gap-2 overflow-x-auto">
                    {d.images.map((src, i) => (
                      <button key={src} type="button" aria-pressed={i === shown} aria-label={t("Photo {n}", { n: i + 1 })} onClick={() => setShown(i)} className="w-16 shrink-0 rounded-control border border-line aria-pressed:border-shop">
                        <StockImage src={src} alt="" ratio="1/1" className="rounded-control" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="space-y-5">
                <p className="eyebrow text-shop">{p.category}</p>
                <h1 className="text-headline">{p.name}</h1>
                {variant ? <PriceTag className="text-2xl" amount={variant.price} /> : null}
                {p.variants.length > 1 ? (
                  <div role="group" aria-label={t("Options")} className="flex flex-wrap gap-2">
                    {p.variants.map((v) => (
                      <Button key={v.id} variant="outline" aria-pressed={v.id === variant?.id} disabled={!v.inStock} onClick={() => setPicked(v.id)} className="aria-pressed:border-shop aria-pressed:bg-shop-tint">
                        {api.variantLabel(v.options)}
                      </Button>
                    ))}
                  </div>
                ) : null}
                <Button
                  size="lg"
                  disabled={!variant?.inStock}
                  onClick={() => {
                    addToCart({ variantId: variant!.id, slug: p.slug, name: p.name, label: api.variantLabel(variant!.options) });
                    toast.success(t("{name} added to your cart", { name: p.name }));
                  }}
                >
                  {t(variant?.inStock ? "Add to cart" : "Out of stock")}
                </Button>
                {variant?.lowStock ? <p className="text-sm text-warning">{t("Only {n} left.", { n: variant.lowStock })}</p> : null}
                {zones.data?.length ? <p className="text-sm text-ink-3">{t("Delivery from {amount}, or collect in person for free.", { amount: formatRWF(Math.min(...zones.data.map((z) => Number(z.fee))), true) })}</p> : null}
                {d?.brand ? <p className="text-sm text-ink-4">{t("Brand: {name}", { name: d.brand })}</p> : null}
                {d?.description ? <p className="whitespace-pre-line text-ink-2">{d.description}</p> : null}
                {d?.specs.length ? (
                  <dl className="divide-y divide-divider text-sm">
                    {d.specs.map((x) => (
                      <div key={x.name} className="flex justify-between gap-4 py-1.5">
                        <dt className="text-ink-4">{x.name}</dt>
                        <dd>{x.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                <section aria-label={t("Reviews")} className="space-y-2 border-t border-line pt-4">
                  <h2 className="font-semibold">{t("Reviews")}{d?.rating ? ` · ${t("{n} of 5", { n: d.rating })}` : ""}</h2>
                  {d?.reviews.length ? (
                    d.reviews.map((r, i) => (
                      <p key={i} className="text-sm">
                        <strong>{r.name}</strong> · {r.rating}/5 <span className="block text-ink-3">{r.body}</span>
                      </p>
                    ))
                  ) : (
                    <p className="text-sm text-ink-4">{t("No reviews yet.")}</p>
                  )}
                  <Link href={`/account/customer/reviews?product=${p.slug}`} className="text-sm text-brand-ink underline">
                    {t("Write a review")}
                  </Link>
                </section>
              </div>
            </div>
          );
        }}
      </Loadable>
    </Container>
  );
}

const toLines = (items: api.CartItem[]) => items.map((i) => ({ type: "variant" as const, id: i.variantId, qty: i.quantity }));

const usePrice = (extra: { pickup?: boolean; code?: string; zoneId?: string; redeem?: checkout.Redeem }, signedIn = false) => {
  const items = useCart();
  const cart = { lines: toLines(items), ...extra };
  return { items, q: useQuery({ queryKey: ["public", "price", cart, signedIn], queryFn: () => checkout.price(cart, signedIn), enabled: items.length > 0, placeholderData: keepPreviousData, retry: false }) };
};

function EmptyCart() {
  const t = useT();
  return <EmptyState title="Your cart is empty" action={<Button asChild><Link href="/shop/products">{t("Browse products")}</Link></Button>} />;
}

function Totals({ p }: { p: checkout.Price }) {
  const t = useT();
  return (
    <dl className="space-y-1 border-t border-line pt-3">
      <div className="flex justify-between"><dt>{t("Subtotal")}</dt><dd><PriceTag amount={p.subtotal} /></dd></div>
      {p.deliveryFee ? <div className="flex justify-between"><dt>{t("Delivery")}</dt><dd><PriceTag amount={p.deliveryFee} /></dd></div> : null}
      {p.discount ? <div className="flex justify-between text-success"><dt>{t("Discount")}</dt><dd>−<PriceTag amount={p.discount} /></dd></div> : null}
      <div className="flex justify-between text-lg"><dt>{t("Total (VAT included)")}</dt><dd><PriceTag amount={p.total} /></dd></div>
      {p.redeemed ? (
        <>
          <div className="flex justify-between text-success"><dt>{t("Points and cards")}</dt><dd>−<PriceTag amount={p.redeemed} /></dd></div>
          <div className="flex justify-between text-lg"><dt>{t("To pay")}</dt><dd><PriceTag amount={p.due ?? 0} /></dd></div>
        </>
      ) : null}
    </dl>
  );
}

export function Cart() {
  const t = useT();
  const { items, q } = usePrice({ pickup: true });
  if (!items.length) return <Container className="py-14"><EmptyCart /></Container>;
  return (
    <Container className="max-w-2xl space-y-5 py-10">
      <h1 className="text-headline">{t("Cart")}</h1>
      <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
        {items.map((l) => (
          <li key={l.variantId} className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <Link href={`/shop/product/${l.slug}`} className="block truncate font-semibold">{l.name}</Link>
              <p className="text-sm text-ink-4">{l.label}</p>
            </div>
            <input type="number" min={1} max={100} aria-label={t("Quantity of {name}", { name: l.name })} value={l.quantity} onChange={(e) => Number(e.target.value) > 0 && setQuantity(l.variantId, Math.min(100, Math.floor(Number(e.target.value))))} className="h-9 w-16 rounded-control border border-input px-2" />
            <Button variant="ghost" size="icon" aria-label={t("Remove {name}", { name: l.name })} onClick={() => setQuantity(l.variantId, 0)}><Trash2Icon /></Button>
          </li>
        ))}
      </ul>
      {/* A product that is no longer sold makes pricing fail; the lines above stay removable. */}
      <Loadable q={q} rows={1}>{(p) => <Totals p={p} />}</Loadable>
      <Button asChild size="lg" className="w-full"><Link href="/shop/checkout">{t("Checkout")}</Link></Button>
    </Container>
  );
}

/** S93: delivery or collection, then pay, on one page. The cart is held, then ordered. */
export function ShopCheckout() {
  const t = useT();
  const [pickup, setPickup] = useState(false);
  const [code, setCode] = useState<string>();
  const zones = useQuery({ queryKey: ["public", "zones"], queryFn: api.zones });
  const [zoneId, setZoneId] = useState<string>();
  const zone = pickup ? undefined : zones.data?.find((z) => z.id === zoneId);
  const [codes, setCodes] = useState<string[]>([]);
  const [usePoints, setUsePoints] = useState(false);
  // A guest gets an error here, which simply means: no points to offer.
  const balance = useQuery({ queryKey: ["public", "buyer-balance"], queryFn: checkout.balance, retry: false });
  const signedIn = !!balance.data;
  const points = usePoints ? (balance.data?.points ?? 0) : 0;
  const redeem = codes.length || points ? { codes, points } : undefined;
  const { items, q } = usePrice({ pickup, code, zoneId: zone?.id, redeem }, signedIn);
  if (!items.length) return <Container className="py-14"><EmptyCart /></Container>;
  return (
    <Container className="max-w-lg space-y-5 py-10">
      <h1 className="text-headline">{t("Checkout")}</h1>
      <label className="block space-y-1.5 text-sm font-medium">
        {t("How do you want it?")}
        <select value={pickup ? "pickup" : "delivery"} onChange={(e) => setPickup(e.target.value === "pickup")} className="h-9 w-full rounded-control border border-input bg-surface px-3">
          <option value="delivery">{t("Deliver to me")}</option>
          <option value="pickup">{t("I will collect it")}</option>
        </select>
      </label>
      {!pickup && zones.data?.length ? (
        <label className="block space-y-1.5 text-sm font-medium">
          {t("Delivery zone")}
          <select value={zoneId ?? ""} onChange={(e) => setZoneId(e.target.value || undefined)} className="h-9 w-full rounded-control border border-input bg-surface px-3">
            <option value="">{t("Choose…")}</option>
            {zones.data.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} ({formatRWF(Number(z.fee), true)})
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <Loadable q={q} rows={1}>{(p) => <Totals p={p} />}</Loadable>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setCode(String(new FormData(e.currentTarget).get("code") ?? "").trim() || undefined);
        }}
      >
        <Input name="code" aria-label={t("Coupon code")} placeholder={t("Coupon code")} />
        <Button type="submit" variant="outline">{t("Apply")}</Button>
      </form>
      {q.data?.error ? <Banner tone="danger">{q.data.error}</Banner> : null}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const card = String(new FormData(e.currentTarget).get("card") ?? "").trim().toUpperCase();
          if (card) setCodes((c) => [...new Set([...c, card])].slice(0, 5));
          e.currentTarget.reset();
        }}
      >
        <Input name="card" aria-label={t("Gift card or store credit code")} placeholder={t("Gift card or store credit code")} />
        <Button type="submit" variant="outline">{t("Use card")}</Button>
      </form>
      {codes.map((c) => (
        <p key={c} className="flex items-center justify-between text-sm">
          {t("Card {code}", { code: c })}
          <Button variant="link" size="sm" onClick={() => setCodes((all) => all.filter((x) => x !== c))}>{t("Remove")}</Button>
        </p>
      ))}
      {q.error ? <Banner tone="danger">{q.error.message}</Banner> : null}
      {balance.data && balance.data.points > 0 ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} />
          {t("Use my {points} points ({amount})", { points: balance.data.points, amount: formatRWF(balance.data.points, true) })}
        </label>
      ) : null}
      {balance.data?.cards
        .filter((c) => !codes.includes(c.code))
        .map((c) => (
          <Button key={c.code} variant="outline" size="sm" onClick={() => setCodes((all) => [...all, c.code].slice(0, 5))}>
            {t(c.kind === "gift" ? "Use gift card {amount}" : "Use store credit {amount}", { amount: formatRWF(Number(c.balance), true) })}
          </Button>
        ))}
      <AutoForm
        key={`${pickup}-${zone?.id}`}
        fields={[
          ...PAY_FIELDS.slice(0, 3),
          ...(pickup || zones.data?.length ? [] : ([{ name: "area", label: "Area or neighbourhood", required: true }] as const)),
          ...(pickup ? [] : ([{ name: "address", label: "Address and landmarks", type: "textarea", required: true }] as const)),
          ...(zone?.slots.length ? ([{ name: "slot", label: "Delivery time", type: "select", required: true, options: zone.slots }] as const) : []),
          pickup ? PAY_FIELDS[3] : { ...PAY_FIELDS[3], options: [...PAY_FIELDS[3].options, { value: "cash", label: "Cash on delivery" }] },
        ]}
        submit="Place order"
        onSubmit={async ({ name, phone, email, method, area, address, slot }) => {
          if (!pickup && zones.data?.length && !zone) throw new Error(t("Choose a delivery zone."));
          const cart = { lines: toLines(items), pickup, zoneId: zone?.id, code: q.data?.error ? undefined : code, redeem };
          const { token } = await checkout.hold(cart);
          let placed: { amount: string };
          try {
            placed = await checkout.placeOrder({ ...cart, token, buyer: { name: name!, phone: phone!, email: email || undefined }, method: method!, area, address, slot }, undefined, signedIn);
          } catch (err) {
            // Give the stock back now rather than in ten minutes.
            await checkout.release(token).catch(() => {});
            throw err;
          }
          clearCart();
          location.assign(method === "cash" || Number(placed.amount) === 0 ? `/shop/order/${token}` : `/pay/${token}?next=/shop/order/${token}`);
        }}
      />
    </Container>
  );
}

/** S94: by the secret cart token. */
export function OrderConfirmation() {
  const t = useT();
  const { ref: token } = useParams<{ ref: string }>();
  const q = useQuery({ queryKey: ["public", "order", token], queryFn: () => checkout.orderStatus(token) });
  return (
    <Container className="max-w-lg py-10">
      <Loadable q={q}>
        {(o) => (
          <EmptyState
            title={o.status === "cancelled" || o.status === "expired" ? t("Order {status}", { status: t(o.status) }) : "Thank you."}
            description={`${t("Order {ref}, {amount}.", { ref: o.orderRef, amount: formatRWF(o.amount, true) })} ${o.status === "paid" ? t("Paid. We will text you when it moves.") : o.status === "cod" ? t("Pay the rider when it arrives.") : o.status === "pending" ? t("Payment is still to come.") : ""}`}
            action={<Button asChild><Link href="/account/customer/orders">{t("My orders")}</Link></Button>}
          />
        )}
      </Loadable>
    </Container>
  );
}

/** S95: the public tracking link. */
export function OrderTracking() {
  const t = useT();
  const { code } = useParams<{ code: string }>();
  const q = useQuery({ queryKey: ["public", "track", code], queryFn: () => api.track(code), refetchInterval: 30_000 });
  return (
    <Container className="max-w-lg py-10">
      <Loadable q={q}>
        {(o) => (
          <div className="space-y-5">
            <h1 className="text-headline">{t("Your order")}</h1>
            <p className="text-ink-3">{t("Order {ref}: {status}", { ref: o.ref, status: t(o.status) })}</p>
            <ul className="divide-y divide-divider">
              {o.lines.map((l, i) => (
                <li key={i} className="flex justify-between py-2"><span>{l.quantity} × {l.name}</span><PriceTag amount={l.amount} /></li>
              ))}
              <li className="flex justify-between py-2">{t("Total")}<PriceTag amount={o.total} /></li>
            </ul>
            <ol className="space-y-2">
              {o.timeline.map((s) => (
                <li key={s.label} className={cn("flex justify-between text-sm", !s.at && "text-ink-4")}><span>{t(s.label)}</span><span>{s.at ? formatDate(s.at, "datetime") : t("Waiting")}</span></li>
              ))}
            </ol>
          </div>
        )}
      </Loadable>
    </Container>
  );
}
