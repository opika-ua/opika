import { uk } from "@opika/i18n";
import { Heading } from "../../ui/Heading";
import { Text } from "../../ui/Text";
import { TextLink } from "../../ui/TextLink";
import { shelterPagePath } from "../shelters/shelter-url";
import type { CityOrganisationsPart } from "./city-page-text";

/** Under the city page's grid (owner, 2026-12-22): the organisations whose animals it lists, each linked. */
export function CityOrganisations({ parts }: { parts: readonly CityOrganisationsPart[] }) {
  return (
    <section
      aria-labelledby="city-organisations-heading"
      data-testid="city-organisations"
      className="flex flex-col gap-4"
    >
      <Heading level={2} id="city-organisations-heading">
        {uk.cityPage.organisationsHeading}
      </Heading>
      <Text>
        {parts.map((part) =>
          part.kind === "text" ? (
            part.text
          ) : (
            // A city can list many organisations: no prefetch, as with the city links below.
            <TextLink key={part.shelterId} href={shelterPagePath(part.shelterId)} prefetch={false}>
              {part.name}
            </TextLink>
          ),
        )}
      </Text>
    </section>
  );
}
