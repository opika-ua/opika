import {
  apiErrors,
  type KabinetAccess,
  type KabinetCursor,
  shelterKabinetContract,
} from "@opika/contracts";
import { implement, ORPCError } from "@orpc/server";
import {
  decodeKabinetAnimalsCursor,
  decodeKabinetHistoryCursor,
  encodeKabinetAnimalsCursor,
  encodeKabinetHistoryCursor,
  kabinetAnimalsFingerprint,
} from "../api/cursor";
import {
  type AccessDecision,
  decideAccess,
  type ShelterReadScope,
  type ShelterWriteScope,
} from "./access";
import type { KabinetContext } from "./context";
import {
  animalsById,
  animalsConfirm,
  animalsCreateDraft,
  animalsDeleteDraft,
  animalsList,
  animalsTransition,
  animalsUndoConfirm,
  animalsUpdate,
} from "./handlers/animals";
import { historyList } from "./handlers/history";
import { photosAdd, photosCrop, photosRemove, photosReorder } from "./handlers/photos";
import {
  profileCancelDonationProposal,
  profileGet,
  profilePause,
  profileProposeDonation,
  profileRemoveLogo,
  profileResume,
  profileSetLogo,
  profileUpdateContact,
  profileUpdateDescription,
  profileUpdateOrganisationKind,
  verificationRequestReview,
} from "./handlers/profile";
import { profileUpdateIdentity } from "./handlers/profile-identity";
import { shelterCitiesSearch } from "./handlers/registry-cities";

const base = implement(shelterKabinetContract).$context<KabinetContext>();

/**
 * The access matrix, applied once for every procedure: it reads the access
 * the contract declares on the procedure (deny-by-default, a procedure with
 * none is refused) and asks `decideAccess`. A handler never decides who may
 * call it; it receives the scope this hands it, with the `shelterId` taken
 * from the actor, never from input.
 */
export function accessOrThrow(
  procedure: { "~orpc": { meta: unknown } },
  context: Pick<KabinetContext, "principal" | "shelterWrites">,
): Exclude<AccessDecision, { kind: "deny" }> {
  const meta = procedure["~orpc"].meta as { access?: KabinetAccess | null };
  const decision = decideAccess(meta.access ?? null, context.principal, context.shelterWrites);
  if (decision.kind === "deny") {
    throw new ORPCError(decision.code, {
      status: apiErrors[decision.code].status,
      message: apiErrors[decision.code].message,
    });
  }
  return decision;
}

const guarded = base.use(async ({ context, procedure, next }) =>
  next({ context: { access: accessOrThrow(procedure, context) } }),
);

/**
 * The scope a handler declared it needs. The contract's access meta and the
 * handler's mode are written in two places, so a mismatch (a write handler
 * on a procedure declared `read`) fails loudly here instead of letting a
 * support view reach a write.
 */
function readScope(access: AccessDecision): ShelterReadScope {
  if (access.kind === "allow_shelter_read" || access.kind === "allow_shelter_write") {
    return access.scope;
  }
  throw new Error(`Shelter handler reached with ${access.kind}`);
}

function writeScope(access: AccessDecision): ShelterWriteScope {
  if (access.kind === "allow_shelter_write") return access.scope;
  throw new Error(`Write handler reached with ${access.kind}`);
}

export const shelterKabinetRouter = guarded.router({
  shelter: {
    profile: {
      get: guarded.shelter.profile.get.handler(({ context }) =>
        profileGet(context, readScope(context.access)),
      ),
      updateContact: guarded.shelter.profile.updateContact.handler(({ context, input, errors }) =>
        profileUpdateContact(context, writeScope(context.access), input, errors),
      ),
      updateDescription: guarded.shelter.profile.updateDescription.handler(
        ({ context, input, errors }) =>
          profileUpdateDescription(context, writeScope(context.access), input, errors),
      ),
      updateOrganisationKind: guarded.shelter.profile.updateOrganisationKind.handler(
        ({ context, input, errors }) =>
          profileUpdateOrganisationKind(context, writeScope(context.access), input, errors),
      ),
      proposeDonation: guarded.shelter.profile.proposeDonation.handler(
        ({ context, input, errors }) =>
          profileProposeDonation(context, writeScope(context.access), input, errors),
      ),
      cancelDonationProposal: guarded.shelter.profile.cancelDonationProposal.handler(
        ({ context }) => profileCancelDonationProposal(context, writeScope(context.access)),
      ),
      pause: guarded.shelter.profile.pause.handler(({ context, input, errors }) =>
        profilePause(context, writeScope(context.access), input, errors),
      ),
      resume: guarded.shelter.profile.resume.handler(({ context, errors }) =>
        profileResume(context, writeScope(context.access), errors),
      ),
      updateIdentity: guarded.shelter.profile.updateIdentity.handler(({ context, input, errors }) =>
        profileUpdateIdentity(context, writeScope(context.access), input, errors),
      ),
    },
    verification: {
      requestReview: guarded.shelter.verification.requestReview.handler(({ context, errors }) =>
        verificationRequestReview(context, writeScope(context.access), errors),
      ),
    },
    cities: {
      search: guarded.shelter.cities.search.handler(({ context, input, errors }) =>
        shelterCitiesSearch(context, readScope(context.access), input, errors),
      ),
    },
    history: {
      list: guarded.shelter.history.list.handler(({ context, input, errors }) => {
        const scope = readScope(context.access);
        let after: { at: Date; id: string } | null = null;
        if (input.cursor !== null) {
          const decoded = decodeKabinetHistoryCursor(
            input.cursor,
            scope.shelterId,
            context.cursorSecret,
          );
          if (decoded === null) throw errors.INVALID_CURSOR();
          after = decoded.data;
        }
        return historyList(
          context,
          scope,
          { after, limit: input.limit },
          (position) =>
            encodeKabinetHistoryCursor(
              position,
              scope.shelterId,
              context.cursorSecret,
            ) as KabinetCursor,
        );
      }),
    },
    animals: {
      list: guarded.shelter.animals.list.handler(({ context, input, errors }) => {
        const scope = readScope(context.access);
        const fingerprint = kabinetAnimalsFingerprint(scope.shelterId, input.filter);
        let after: { at: Date; id: string } | null = null;
        if (input.cursor !== null) {
          const decoded = decodeKabinetAnimalsCursor(
            input.cursor,
            fingerprint,
            context.cursorSecret,
          );
          if (decoded === null) throw errors.INVALID_CURSOR();
          after = decoded.data;
        }
        return animalsList(
          context,
          scope,
          { filter: input.filter, after, limit: input.limit },
          (position) =>
            encodeKabinetAnimalsCursor(
              position,
              fingerprint,
              context.cursorSecret,
            ) as KabinetCursor,
        );
      }),
      byId: guarded.shelter.animals.byId.handler(({ context, input, errors }) =>
        animalsById(context, readScope(context.access), input, errors),
      ),
      createDraft: guarded.shelter.animals.createDraft.handler(({ context, input, errors }) =>
        animalsCreateDraft(context, writeScope(context.access), input, errors),
      ),
      update: guarded.shelter.animals.update.handler(({ context, input, errors }) =>
        animalsUpdate(context, writeScope(context.access), input, errors),
      ),
      transition: guarded.shelter.animals.transition.handler(({ context, input, errors }) =>
        animalsTransition(context, writeScope(context.access), input, errors),
      ),
      confirm: guarded.shelter.animals.confirm.handler(({ context, input, errors }) =>
        animalsConfirm(context, writeScope(context.access), input, errors),
      ),
      undoConfirm: guarded.shelter.animals.undoConfirm.handler(({ context, input, errors }) =>
        animalsUndoConfirm(context, writeScope(context.access), input, errors),
      ),
      deleteDraft: guarded.shelter.animals.deleteDraft.handler(({ context, input, errors }) =>
        animalsDeleteDraft(context, writeScope(context.access), input, errors),
      ),
    },
    photos: {
      add: guarded.shelter.photos.add.handler(({ context, input, errors }) =>
        photosAdd(context, writeScope(context.access), input, errors),
      ),
      reorder: guarded.shelter.photos.reorder.handler(({ context, input, errors }) =>
        photosReorder(context, writeScope(context.access), input, errors),
      ),
      remove: guarded.shelter.photos.remove.handler(({ context, input, errors }) =>
        photosRemove(context, writeScope(context.access), input, errors),
      ),
      crop: guarded.shelter.photos.crop.handler(({ context, input, errors }) =>
        photosCrop(context, writeScope(context.access), input, errors),
      ),
    },
    logo: {
      set: guarded.shelter.logo.set.handler(({ context, input, errors }) =>
        profileSetLogo(context, writeScope(context.access), input, errors),
      ),
      remove: guarded.shelter.logo.remove.handler(({ context }) =>
        profileRemoveLogo(context, writeScope(context.access)),
      ),
    },
  },
});

export type ShelterKabinetRouter = typeof shelterKabinetRouter;
