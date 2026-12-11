import React, { type FormEvent, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormattedAmountInput } from "@/components/ui/formatted-amount-input";
import { Input } from "@/components/ui/input";
import { getAmountLimitError } from "@/services/rate/amountValidation";
import { getLimits, getRequestLimits } from "@/services/rate/getLimits";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";

export type SpendEstimation = "naira" | "dollar" | "crypto";
type AmountTransactionType = "transfer" | "gift" | "request";
type SpendTransactionType = AmountTransactionType | "claimGift" | "payRequest";

export type SpendTransactionValues =
  | { transactionType: AmountTransactionType; amount: string; estimation: SpendEstimation }
  | { transactionType: "claimGift"; giftId: string }
  | { transactionType: "payRequest"; requestId: string };

interface SendMoneyProps {
  onSubmit: (values: SpendTransactionValues) => void;
}

const currencyOptions: Array<{
  value: SpendEstimation;
  symbol: string;
  label: string;
}> = [
  { value: "naira", symbol: "₦", label: "Naira" },
  { value: "dollar", symbol: "$", label: "Dollar" },
  { value: "crypto", symbol: "₿", label: "Crypto" },
];

const SendMoney = ({ onSubmit }: SendMoneyProps) => {
  const [transactionType, setTransactionType] =
    useState<SpendTransactionType>("transfer");
  const [amount, setAmount] = useState("");
  const [estimation, setEstimation] = useState<SpendEstimation>("naira");
  const [submittedEmpty, setSubmittedEmpty] = useState(false);
  const [enteredId, setEnteredId] = useState("");
  const [idError, setIdError] = useState("");
  const isRequest = transactionType === "request";
  const idType =
    transactionType === "claimGift" ? "gift" : transactionType === "payRequest" ? "request" : null;
  const idLabel = idType ? `Enter your ${idType} ID` : "";
  const amountLabel = isRequest ? "Amount to request in naira" : "Amount to spend";
  // Fiat limits do not depend on the crypto price. The dashboard's Crypto
  // option starts transfers and gifts in BTC, which needs a BTC quote.
  const limitAsset = estimation === "crypto" ? "BTC" : "USDT";
  const { data: limits, isFetching, refetch } = useQuery({
    queryKey: ["amount-limits", isRequest ? "request" : limitAsset, estimation],
    queryFn: () =>
      isRequest ? getRequestLimits() : getLimits(limitAsset, estimation),
    enabled: !idType,
  });

  const numericAmount = Number(amount);
  const isPositive = Number.isFinite(numericAmount) && numericAmount > 0;
  const amountError = !isPositive && (amount || submittedEmpty)
    ? "Enter an amount greater than zero."
    : getAmountLimitError(amount, limits ?? null);
  const limitsMessage = amount && !limits
    ? isFetching
      ? "Checking amount limits…"
      : "Couldn’t check amount limits. Select Go to try again."
    : "";
  const fieldError = idType ? idError : amountError;
  const fieldMessage = idType ? idError : amountError || limitsMessage;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (transactionType === "claimGift" || transactionType === "payRequest") {
      const id = enteredId.trim().toUpperCase();
      if (!/^2S-[A-Z0-9]{6}$/.test(id)) {
        setIdError(id ? `Enter a valid ${idType} ID, for example 2S-HKVT5E.` : `${idLabel}.`);
        return;
      }

      onSubmit(transactionType === "claimGift"
        ? { transactionType, giftId: id }
        : { transactionType, requestId: id });
      return;
    }

    if (!amount) {
      setSubmittedEmpty(true);
      return;
    }
    if (amountError) return;
    if (!limits) {
      if (!isFetching) void refetch();
      return;
    }

    onSubmit({ transactionType, amount, estimation });
  };

  return (
    <div className="w-full max-w-[21rem]">
      <div className="relative mb-2">
        <label htmlFor="home-spend-type" className="sr-only">
          Transaction type
        </label>
        <select
          id="home-spend-type"
          value={transactionType}
          onChange={(event) => {
            const type = event.target.value as SpendTransactionType;
            setTransactionType(type);
            setSubmittedEmpty(false);
            setEnteredId("");
            setIdError("");
            if (type === "request" && estimation !== "naira") {
              setEstimation("naira");
              setAmount("");
            }
          }}
          className="h-10 w-full cursor-pointer appearance-none rounded-full border border-blue-100 bg-white pl-4 pr-10 text-base font-medium text-blue-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:text-sm"
        >
          <option value="transfer">Send money</option>
          <option value="gift">Create gift</option>
          <option value="claimGift">Claim gift</option>
          <option value="request">Request payment</option>
          <option value="payRequest">Pay a request</option>
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600"
          aria-hidden="true"
        />
      </div>
      <form
        onSubmit={handleSubmit}
        className={cn(
          "flex h-11 w-full items-stretch overflow-hidden rounded-full border-2 bg-white shadow-md focus-within:ring-2",
          fieldError
            ? "border-red-500 focus-within:ring-red-400"
            : "border-white focus-within:ring-blue-400",
        )}
      >
        {!idType && (isRequest ? (
          <span aria-hidden="true" className="flex w-12 shrink-0 items-center justify-center border-r border-blue-100 bg-blue-50 text-xl font-extrabold text-blue-700">
            ₦
          </span>
        ) : (
          <Select
            value={estimation}
            onValueChange={(value) => {
              setEstimation(value as SpendEstimation);
              setSubmittedEmpty(false);
            }}
          >
            <SelectTrigger
              id="home-spend-currency"
              aria-label="Amount currency"
              className="h-full w-[4.75rem] shrink-0 rounded-l-full rounded-r-none border-0 border-r border-blue-100 bg-blue-50 px-3 text-blue-700 shadow-none focus:ring-0 [&>svg]:h-5 [&>svg]:w-5 [&>svg]:text-blue-600 [&>svg]:opacity-100"
            >
              <span className="text-xl font-extrabold leading-none" aria-hidden="true">
                {currencyOptions.find((option) => option.value === estimation)?.symbol}
              </span>
            </SelectTrigger>
            <SelectContent className="min-w-[10rem] rounded-xl border-blue-100 bg-white p-1 shadow-xl">
              {currencyOptions.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  className="cursor-pointer rounded-lg py-2.5 text-sm text-gray-700 focus:bg-blue-50 focus:text-blue-700"
                >
                  <span className="inline-flex items-center gap-3">
                    <span className="w-6 text-center text-lg font-extrabold text-blue-700">
                      {option.symbol}
                    </span>
                    <span className="font-medium">{option.label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}

        <label htmlFor="home-spend-value" className="sr-only">
          {idType ? idLabel : amountLabel}
        </label>
        {idType ? (
          <Input
            id="home-spend-value"
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldMessage ? "home-spend-value-message" : undefined}
            value={enteredId}
            onChange={(event) => {
              setEnteredId(event.target.value);
              setIdError("");
            }}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder={idLabel}
            className="h-full min-w-0 flex-1 rounded-none border-0 bg-white px-4 text-base text-gray-900 shadow-none placeholder:text-gray-400 focus-visible:ring-0 md:text-sm"
          />
        ) : (
          <FormattedAmountInput
            id="home-spend-value"
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldMessage ? "home-spend-value-message" : undefined}
            value={amount}
            onValueChange={(value) => {
              setAmount(value);
              setSubmittedEmpty(false);
            }}
            formatAsCurrency={estimation !== "crypto"}
            placeholder="Enter amount"
            className="h-full min-w-0 flex-1 rounded-none border-0 bg-white px-2 text-base text-gray-900 shadow-none outline-none placeholder:text-gray-400 focus-visible:ring-0 md:text-sm"
          />
        )}

        <Button
          type="submit"
          aria-label="Continue in chat"
          disabled={!idType && (Boolean(amountError) || Boolean(amount && !limits && isFetching))}
          className="h-full shrink-0 rounded-none bg-blue-500 px-2.5 text-white hover:bg-blue-600"
        >
          <span className="hidden sm:inline">Go</span>
          <ArrowRight className="h-4 w-4 sm:ml-1.5" aria-hidden="true" />
        </Button>
      </form>

      {fieldMessage && (
        <p
          id="home-spend-value-message"
          role={fieldError ? "alert" : "status"}
          className={cn(
            "mt-2 text-center text-xs font-medium",
            fieldError ? "text-red-700" : "text-gray-700",
          )}
        >
          {fieldMessage}
        </p>
      )}
    </div>
  );
};

export default SendMoney;
