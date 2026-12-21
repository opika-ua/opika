import { Text } from "../../ui/Text";
import { TextLink } from "../../ui/TextLink";
import { shelterPagePath } from "../shelters/shelter-url";
import type { CityIntroPart } from "./city-page-text";

/** The city page's intro under its heading: each named organisation links to its page. */
export function CityIntro({ parts }: { parts: readonly CityIntroPart[] }) {
  return (
    <Text look="lead" className="mt-3 text-ink-2">
      {parts.map((part) =>
        part.kind === "text" ? (
          part.text
        ) : (
          // Up to five links under the heading: no prefetch, as with the animal page's shelter link.
          <TextLink key={part.shelterId} href={shelterPagePath(part.shelterId)} prefetch={false}>
            {part.name}
          </TextLink>
        ),
      )}
    </Text>
  );
}
