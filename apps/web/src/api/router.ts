import { contract } from "@opika/contracts";
import { implement } from "@orpc/server";
import type { AppContext } from "./context";
import { animalsById, animalsCardsByIds, animalsNeighbours } from "./handlers/animals";
import { citiesByIds, citiesResolveTokens, citiesWithPages } from "./handlers/cities";
import {
  galleryFacetCounts,
  galleryList,
  galleryOrganisationCounts,
  galleryRelaxationCounts,
} from "./handlers/gallery";
import { regionsList } from "./handlers/regions";
import { animalsReveal } from "./handlers/reveal";
import { revealsListMine } from "./handlers/reveals-list";
import { sessionBootstrap } from "./handlers/session";
import { sheltersById, sheltersListed } from "./handlers/shelters";
import { showcaseList } from "./handlers/showcase";

/**
 * The oRPC router, implementing the contract from @opika/contracts.
 *
 * Each handler receives the validated input and the AppContext. oRPC validates
 * outputs against the contract's output schema and strips extra fields - this
 * is the runtime guarantee that `pick`-based views actually hold over the wire.
 */
const impl = implement(contract).$context<AppContext>();

export const router = impl.router({
  session: {
    bootstrap: impl.session.bootstrap.handler(({ input, context }) =>
      sessionBootstrap(input, context),
    ),
  },
  cities: {
    byIds: impl.cities.byIds.handler(({ input, context }) => citiesByIds(input, context)),
    resolveTokens: impl.cities.resolveTokens.handler(({ input, context }) =>
      citiesResolveTokens(input, context),
    ),
    withPages: impl.cities.withPages.handler(({ input, context }) =>
      citiesWithPages(input, context),
    ),
  },
  regions: {
    list: impl.regions.list.handler(({ input, context }) => regionsList(input, context)),
  },
  gallery: {
    list: impl.gallery.list.handler(({ input, context }) => galleryList(input, context)),
    relaxationCounts: impl.gallery.relaxationCounts.handler(({ input, context }) =>
      galleryRelaxationCounts(input, context),
    ),
    facetCounts: impl.gallery.facetCounts.handler(({ input, context }) =>
      galleryFacetCounts(input, context),
    ),
    organisationCounts: impl.gallery.organisationCounts.handler(({ input, context }) =>
      galleryOrganisationCounts(input, context),
    ),
  },
  animals: {
    byId: impl.animals.byId.handler(({ input, context, errors }) =>
      animalsById(input, context, errors),
    ),
    reveal: impl.animals.reveal.handler(({ input, context, errors }) =>
      animalsReveal(input, context, errors),
    ),
    cardsByIds: impl.animals.cardsByIds.handler(({ input, context }) =>
      animalsCardsByIds(input, context),
    ),
    neighbours: impl.animals.neighbours.handler(({ input, context }) =>
      animalsNeighbours(input, context),
    ),
  },
  reveals: {
    listMine: impl.reveals.listMine.handler(({ input, context, errors }) =>
      revealsListMine(input, context, errors),
    ),
  },
  shelters: {
    byId: impl.shelters.byId.handler(({ input, context, errors }) =>
      sheltersById(input, context, errors),
    ),
    listed: impl.shelters.listed.handler(({ context }) => sheltersListed(context)),
  },
  showcase: {
    list: impl.showcase.list.handler(({ input, context }) => showcaseList(input, context)),
  },
});
