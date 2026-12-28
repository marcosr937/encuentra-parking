import { expect, test, type Page } from "@playwright/test";

async function resetApp(page: Page) {
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function onboardVisitor(page: Page) {
  await page.getByTestId("btn-start").click();
  await page.getByTestId("role-visitor").click();
  await page.getByTestId("label-C").click();
  await page.getByTestId("btn-vehicle-continue").click();
  await page.getByTestId("btn-manual-search").click();
}

test.describe("Flujos Encuentra Parking", () => {
  test("flujo A: visitante busca, abre zona, pide cómo llegar y confirma", async ({ page }) => {
    await resetApp(page);
    await onboardVisitor(page);
    await expect(page.getByText("Datos de demostración")).toBeVisible();
    await page.getByTestId("search-input").fill("Teatro");
    await page.getByTestId("dest-teatro").click();
    await page.getByRole("button", { name: "Lista" }).click();
    await page.getByTestId("zone-puerto").click();
    await expect(page.getByRole("dialog").getByText(/Confirmada (hoy|hace)/)).toBeVisible();
    await expect(page.getByRole("dialog").getByText("La app no promete plaza libre")).toBeVisible();
    await page.getByTestId("btn-directions").click();
    await expect(page.getByRole("heading", { name: "¿Pudiste aparcar?" })).toBeVisible();
    await page.getByTestId("btn-parked-yes").click();
    await expect(page.getByText("Has confirmado esta zona")).toBeVisible();
  });

  test("flujo B: vecino aporta una zona y la ve en el mapa", async ({ page }) => {
    await resetApp(page);
    await page.getByTestId("btn-start").click();
    await page.getByTestId("role-neighbor").click();
    await page.getByTestId("label-C").click();
    await page.getByTestId("btn-vehicle-continue").click();
    await page.getByTestId("btn-manual-search").click();
    await page.getByTestId("tab-contribute").click();
    await page.getByTestId("contribute-map").locator(".leaflet-container").click({ position: { x: 140, y: 120 } });
    await page.getByTestId("btn-contribute-next").click();
    await page.getByTestId("zone-name").fill("Calles junto al mercado");
    await page.getByRole("button", { name: "Revisar y publicar" }).click();
    await page.getByTestId("btn-publish").click();
    await expect(page.getByRole("heading", { name: "Gracias por aportar" })).toBeVisible();
    await expect(page.getByText("Vas a ayudar a quien visite tu ciudad")).toBeVisible();
    await page.getByTestId("btn-see-on-map").click();
    await expect(page.getByRole("heading", { name: "Calles junto al mercado" })).toBeVisible();
  });

  test("flujo C: no pude aparcar deja la zona en revisión", async ({ page }) => {
    await resetApp(page);
    await onboardVisitor(page);
    await page.getByTestId("search-input").fill("Teatro");
    await page.getByTestId("dest-teatro").click();
    await page.getByRole("button", { name: "Lista" }).click();
    await page.getByTestId("zone-ensanche").click();
    await page.getByTestId("btn-directions").click();
    await expect(page.getByRole("heading", { name: "¿Pudiste aparcar?" })).toBeVisible();
    await page.getByTestId("btn-parked-no").click();
    await page.getByTestId("reason-lleno").click();
    await expect(page.getByRole("dialog").getByText("En revisión")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("Zona marcada para revisar.")).toBeVisible();
  });
});
