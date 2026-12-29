import { prisma } from "@/lib/db";
import { accessRole, assertCompany, AuthError, type Viewer } from "@/lib/guards";
import { encryptPayoutBank, maskPayoutAccount } from "@/lib/payout-crypto";
import { requireActiveCompany } from "@/server/scope";

function assertOffice(viewer: Viewer) {
  const role = accessRole(viewer);
  if (role !== "ADMIN" && role !== "MANAGER") throw new AuthError("Only admins and managers can manage payout accounts.");
  return assertCompany(viewer);
}

export function payoutAccountView(company: {
  payoutAccountHolder: string | null;
  payoutBankName: string | null;
  payoutAccountType: string | null;
  payoutRoutingLast4: string | null;
  payoutAccountLast4: string | null;
}) {
  return {
    accountHolder: company.payoutAccountHolder,
    bankName: company.payoutBankName,
    accountType: company.payoutAccountType,
    routingLast4: company.payoutRoutingLast4,
    accountLast4: company.payoutAccountLast4,
    masked: maskPayoutAccount(company),
    ready: Boolean(company.payoutAccountLast4),
  };
}

export async function savePayoutAccount(
  viewer: Viewer,
  input: { accountHolder?: string; bankName?: string; accountType?: string; routingNumber?: string; accountNumber?: string },
) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  const accountHolder = input.accountHolder?.trim() || "";
  const bankName = input.bankName?.trim() || "";
  const accountType = input.accountType === "SAVINGS" ? "SAVINGS" : input.accountType === "CHECKING" ? "CHECKING" : "";
  const routingNumber = (input.routingNumber || "").replace(/\D/g, "");
  const accountNumber = (input.accountNumber || "").replace(/\D/g, "");
  if (accountHolder.length < 2) throw new AuthError("Enter the account holder name.");
  if (bankName.length < 2) throw new AuthError("Enter the bank name.");
  if (!accountType) throw new AuthError("Choose checking or savings.");
  if (!/^\d{9}$/.test(routingNumber)) throw new AuthError("Routing number must be 9 digits.");
  if (accountNumber.length < 4 || accountNumber.length > 17) throw new AuthError("Enter a valid account number.");
  const company = await prisma.company.update({
    where: { id: companyId },
    data: {
      payoutAccountHolder: accountHolder,
      payoutBankName: bankName,
      payoutAccountType: accountType,
      payoutRoutingLast4: routingNumber.slice(-4),
      payoutAccountLast4: accountNumber.slice(-4),
      payoutBankEncrypted: encryptPayoutBank({ routingNumber, accountNumber }),
      mercuryRecipientId: null,
    },
  });
  return payoutAccountView(company);
}

export async function clearPayoutAccount(viewer: Viewer) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  const company = await prisma.company.update({
    where: { id: companyId },
    data: {
      payoutAccountHolder: null,
      payoutBankName: null,
      payoutAccountType: null,
      payoutRoutingLast4: null,
      payoutAccountLast4: null,
      payoutBankEncrypted: null,
      mercuryRecipientId: null,
    },
  });
  return payoutAccountView(company);
}
