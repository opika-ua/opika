import type { RegistryShelterView } from "@opika/contracts";
import type { ExactAddress } from "@opika/domain";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vitest";
import { OperatorActionsProvider, type Reread } from "./operator-actions";
import type { RegistryActionsClient } from "./registry-actions-client";

/**
 * Test-only: the record S4 reads, a fake of the picked browser client with
 * its shape, and the provider around a control. Imported by the actions'
 * tests only, so it never reaches a bundle. The server side of each call is
 * `kabinet/registry.test.ts`'s.
 */

export const SHELTER_ID = "51000000-0000-4000-8000-000000000001" as RegistryShelterView["id"];
export const MODERATOR = "11111111-1111-4111-8111-111111111111" as never;
export const ADMIN_ID = "33333333-3333-4333-8333-333333333333" as never;

/** The fixture's verified data, named so a test can spread it whole (the view's fields are nullable). */
export const FIXTURE_LEGAL_ENTITY = {
  kind: "registered_ngo",
  legalName: "ГО «Домівка для хвостатих»",
  edrpou: "43218765" as never,
  registeredAt: new Date("2020-01-01T00:00:00Z"),
} as const satisfies NonNullable<RegistryShelterView["legalEntity"]>;

export const FIXTURE_ADDRESS = {
  line1: "вул. Київська, 300",
  line2: null,
  postalCode: "07400",
  cityId: "c1000000-0000-4000-8000-000000000001" as never,
  district: null,
  coordinates: { lat: 50.5, lng: 30.8 },
} as const satisfies ExactAddress;

export function registryView(overrides: Partial<RegistryShelterView> = {}): RegistryShelterView {
  return {
    id: SHELTER_ID,
    displayName: "Домівка",
    earlyListing: { state: { kind: "none" }, periodsUsed: 0 },
    description: { uk: "Опис", en: null },
    organisationKind: null,
    legalEntity: FIXTURE_LEGAL_ENTITY,
    publicLocation: {
      precision: "fuzzed_address",
      cityId: "c1000000-0000-4000-8000-000000000001" as never,
      district: null,
      approximate: { lat: 50.5, lng: 30.8 } as never,
    },
    premises: { kind: "address", address: FIXTURE_ADDRESS },
    contact: { primary: { kind: "phone", e164: "+380671234567" }, additional: [] },
    donation: null,
    pendingDonation: null,
    freshnessReminderOffAt: null,
    verification: {
      status: "pending",
      submittedAt: new Date("2026-10-01T09:00:00Z"),
      evidence: { items: [], submittedAt: new Date("2026-10-01T09:00:00Z") },
    },
    createdAt: new Date("2026-10-01T09:00:00Z"),
    lastUpdatedAt: new Date("2026-10-01T09:00:00Z"),
    version: 3,
    admins: [],
    ...overrides,
  };
}

/** The same record with another early-listing state (the operator's derived view of it). */
export const withEarlyListing = (
  view: RegistryShelterView,
  earlyListing: RegistryShelterView["earlyListing"],
): RegistryShelterView => ({ ...view, earlyListing, version: view.version + 1 });

/** The same record with another verification state, everything else kept. */
export const withVerification = (
  view: RegistryShelterView,
  verification: RegistryShelterView["verification"],
): RegistryShelterView => ({ ...view, verification, version: view.version + 1 });

export const apiError = (code: string, data?: unknown) =>
  Object.assign(new Error(code), { code, ...(data === undefined ? {} : { data }) });

/** What a dropped connection looks like to the browser client: fetch throws, no code. */
export const lostAnswer = () => new TypeError("Failed to fetch");

type Fns = {
  shelters: Record<keyof RegistryActionsClient["registry"]["shelters"], ReturnType<typeof vi.fn>>;
  verification: Record<
    keyof RegistryActionsClient["registry"]["verification"],
    ReturnType<typeof vi.fn>
  >;
  earlyListing: Record<
    keyof RegistryActionsClient["registry"]["earlyListing"],
    ReturnType<typeof vi.fn>
  >;
  donation: Record<keyof RegistryActionsClient["registry"]["donation"], ReturnType<typeof vi.fn>>;
  admins: Record<keyof RegistryActionsClient["registry"]["admins"], ReturnType<typeof vi.fn>>;
  support: Record<keyof RegistryActionsClient["registry"]["support"], ReturnType<typeof vi.fn>>;
};

export type FakeOverrides = {
  [K in keyof Fns]?: Partial<Fns[K]>;
};

const unexpected = (path: string) =>
  vi.fn(async () => {
    throw new Error(`unexpected call: ${path}`);
  });

export function fakeClient(overrides: FakeOverrides = {}) {
  const fns: Fns = {
    shelters: {
      updateProfile: unexpected("shelters.updateProfile"),
      updateVerifiedData: unexpected("shelters.updateVerifiedData"),
      deletionCounts: unexpected("shelters.deletionCounts"),
      delete: unexpected("shelters.delete"),
      ...overrides.shelters,
    },
    verification: {
      startReview: unexpected("startReview"),
      approve: unexpected("approve"),
      reject: unexpected("reject"),
      suspend: unexpected("suspend"),
      reinstate: unexpected("reinstate"),
      resubmit: unexpected("resubmit"),
      addEvidence: unexpected("addEvidence"),
      ...overrides.verification,
    },
    earlyListing: {
      allow: unexpected("earlyListing.allow"),
      revoke: unexpected("earlyListing.revoke"),
      ...overrides.earlyListing,
    },
    donation: {
      approve: unexpected("donation.approve"),
      reject: unexpected("donation.reject"),
      remove: unexpected("donation.remove"),
      ...overrides.donation,
    },
    admins: {
      invite: unexpected("admins.invite"),
      resendInvite: unexpected("admins.resendInvite"),
      remove: unexpected("admins.remove"),
      ...overrides.admins,
    },
    support: { enter: unexpected("support.enter"), ...overrides.support },
  };
  return { fns, client: { registry: fns } as unknown as RegistryActionsClient };
}

export function renderWithActions(
  ui: ReactNode,
  options: {
    view?: RegistryShelterView;
    client?: FakeOverrides;
    /** The record the page holds after a re-read; defaults to the one it started with. */
    reread?: Reread;
    navigate?: (to: string) => void;
  } = {},
) {
  const view = options.view ?? registryView();
  const { fns, client } = fakeClient(options.client);
  const reread = vi.fn(options.reread ?? (async () => view));
  const navigate = vi.fn(options.navigate ?? (() => {}));
  const result = render(
    <OperatorActionsProvider view={view} reread={reread} client={client} navigate={navigate}>
      {ui}
    </OperatorActionsProvider>,
  );
  return { ...result, fns, reread, navigate };
}

/** A promise the test settles by hand, to look at the screen while a call is in flight. */
export function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
