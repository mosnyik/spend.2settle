import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Body from "@/components/dashboard/Body";
import SendMoney from "@/components/dashboard/SendMoney";
import { getLimits, getRequestLimits, type RateLimits } from "@/services/rate/getLimits";

const { addMessages } = vi.hoisted(() => ({ addMessages: vi.fn() }));
vi.mock("stores/chatStore", () => ({ default: { getState: () => ({ addMessages }) } }));
vi.mock("@/core/ChatBot", () => ({ default: () => <div role="dialog" aria-label="Chat" /> }));
vi.mock("@/components/dashboard/DisplayTransactions", () => ({ default: () => null }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/hooks/rates/useRate", () => ({ default: () => ({ isLoading: true }) }));
vi.mock("@/hooks/dashboard/useTotalVolume", () => ({ default: () => ({ isLoading: true }) }));
vi.mock("@/services/rate/getLimits", () => ({
  getLimits: vi.fn(),
  getRequestLimits: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function renderDashboard() {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Body />
    </QueryClientProvider>,
  );
}

it("checks dashboard limits as the amount changes and only opens chat for a valid amount", async () => {
  let resolveLimits!: (limits: RateLimits) => void;
  vi.mocked(getLimits).mockReturnValue(new Promise((resolve) => {
    resolveLimits = resolve;
  }));
  const onSubmit = vi.fn();
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <SendMoney onSubmit={onSubmit} />
    </QueryClientProvider>,
  );

  const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Amount to spend" });
  const go = screen.getByRole<HTMLButtonElement>("button", { name: "Continue in chat" });
  fireEvent.change(input, { target: { value: "99" } });
  expect(go.disabled).toBe(true);
  fireEvent.submit(go.form!);
  expect(onSubmit).not.toHaveBeenCalled();

  resolveLimits({ min: 100, max: 2000, unit: "NGN", rate: 1500, cryptoPrice: 1 });
  expect((await screen.findByRole("alert")).textContent).toBe("Minimum amount is ₦100.00.");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(go.disabled).toBe(true);

  fireEvent.change(input, { target: { value: "2,001" } });
  expect(screen.getByRole("alert").textContent).toBe("Maximum amount is ₦2,000.00.");
  fireEvent.submit(go.form!);
  expect(onSubmit).not.toHaveBeenCalled();

  fireEvent.change(input, { target: { value: "2,000" } });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(input.getAttribute("aria-invalid")).toBe("false");
  expect(go.disabled).toBe(false);
  fireEvent.click(go);
  expect(onSubmit).toHaveBeenCalledWith({
    transactionType: "transfer",
    amount: "2000",
    estimation: "naira",
  });
});

it.each([
  ["transfer", "TransferForm"],
  ["gift", "GiftForm"],
  ["request", "RequestPaymentForm"],
])("opens %s in chat and carries over the amount", async (type, formName) => {
  const limits = { min: 100, max: 2000, unit: "NGN", rate: 1500, cryptoPrice: 1 };
  vi.mocked(getLimits).mockResolvedValue(limits);
  vi.mocked(getRequestLimits).mockResolvedValue(limits);

  renderDashboard();

  expect(screen.queryByRole("link", { name: "Switch to Global App" })).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Transaction type" }), {
    target: { value: type },
  });
  const isRequest = type === "request";
  if (isRequest) {
    expect(getRequestLimits).toHaveBeenCalled();
    expect(screen.queryByRole("combobox", { name: "Amount currency" })).toBeNull();
  }
  fireEvent.change(screen.getByRole("textbox", {
    name: isRequest ? "Amount to request in naira" : "Amount to spend",
  }), { target: { value: "500" } });

  const go = screen.getByRole<HTMLButtonElement>("button", { name: "Continue in chat" });
  await waitFor(() => expect(go.disabled).toBe(false));
  fireEvent.click(go);

  expect(screen.getByRole("dialog", { name: "Chat" })).toBeDefined();
  expect(addMessages).toHaveBeenCalledWith([
    expect.objectContaining({
      intent: expect.objectContaining({
        name: formName,
        props: expect.objectContaining({
          initialValues: isRequest ? { amount: "500" } : { amount: "500", estimation: "naira" },
        }),
      }),
    }),
  ]);
});

it.each([
  ["claimGift", "gift", "ClaimGiftForm", "giftId"],
  ["payRequest", "request", "FulfillRequestForm", "requestId"],
])("opens %s in chat using the ID instead of an amount", (type, label, formName, idKey) => {
  vi.mocked(getLimits).mockReturnValue(new Promise(() => {}));
  renderDashboard();

  fireEvent.change(screen.getByRole("combobox", { name: "Transaction type" }), {
    target: { value: type },
  });
  const idInput = screen.getByRole("textbox", { name: `Enter your ${label} ID` });
  const go = screen.getByRole("button", { name: "Continue in chat" });
  expect(screen.queryByPlaceholderText("Enter amount")).toBeNull();
  expect(screen.queryByRole("combobox", { name: "Amount currency" })).toBeNull();
  expect(getRequestLimits).not.toHaveBeenCalled();

  fireEvent.change(idInput, { target: { value: "invalid" } });
  fireEvent.click(go);
  expect(screen.getByRole("alert").textContent).toContain(`Enter a valid ${label} ID`);
  expect(addMessages).not.toHaveBeenCalled();

  fireEvent.change(idInput, { target: { value: " 2s-hkvt5e " } });
  fireEvent.click(go);
  expect(screen.getByRole("dialog", { name: "Chat" })).toBeDefined();
  expect(addMessages).toHaveBeenCalledWith([
    expect.objectContaining({
      intent: expect.objectContaining({
        name: formName,
        props: expect.objectContaining({ initialValues: { [idKey]: "2S-HKVT5E" } }),
      }),
    }),
  ]);
});
