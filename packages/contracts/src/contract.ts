import {
  animalsByIdContract,
  animalsCardsByIdsContract,
  animalsNeighboursContract,
  animalsRevealContract,
} from "./procedures/animals";
import {
  citiesByIdsContract,
  citiesResolveTokensContract,
  citiesWithPagesContract,
} from "./procedures/cities";
import {
  galleryFacetCountsContract,
  galleryListContract,
  galleryOrganisationCountsContract,
  galleryRelaxationCountsContract,
} from "./procedures/gallery";
import { regionsListContract } from "./procedures/regions";
import { revealsListMineContract } from "./procedures/reveals";
import { sessionBootstrapContract } from "./procedures/session";
import { sheltersByIdContract, sheltersListedContract } from "./procedures/shelters";
import { showcaseListContract } from "./procedures/showcase";

/**
 * The API surface, as data.
 *
 * Every entry is a declarative object with no implementation attached -
 * handlers live in the app that serves them. Keeping the whole surface in one
 * package is what makes a future major-version migration of the contract
 * library a change to this package alone.
 */
export const contract = {
  session: {
    bootstrap: sessionBootstrapContract,
  },
  cities: {
    byIds: citiesByIdsContract,
    resolveTokens: citiesResolveTokensContract,
    withPages: citiesWithPagesContract,
  },
  regions: {
    list: regionsListContract,
  },
  gallery: {
    list: galleryListContract,
    relaxationCounts: galleryRelaxationCountsContract,
    facetCounts: galleryFacetCountsContract,
    organisationCounts: galleryOrganisationCountsContract,
  },
  animals: {
    byId: animalsByIdContract,
    reveal: animalsRevealContract,
    cardsByIds: animalsCardsByIdsContract,
    neighbours: animalsNeighboursContract,
  },
  reveals: {
    listMine: revealsListMineContract,
  },
  shelters: {
    byId: sheltersByIdContract,
    listed: sheltersListedContract,
  },
  showcase: {
    list: showcaseListContract,
  },
} as const;

export type AppContract = typeof contract;
