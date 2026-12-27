"use client";

import {
  AvatarGroup,
  Carousel,
  Column,
  Flex,
  Heading,
  SmartLink,
  Text,
} from "@once-ui-system/core";
import Link from "next/link";
import { getOverview, getWhyItStandsOut, getWorkPoints } from "@/utils/sections";

interface ProjectCardProps {
  images: string[];
  title: string;
  content: string;
  description: string;
  avatars: { src: string }[];
  /** The project's own page on this site */
  href: string;
  /** Where the project can be played, if it is online */
  playLink?: string;
  postTags?: string[];
  compact?: boolean;
  /** Load the first image straight away, for cards near the top of the page */
  priority?: boolean;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({
  images = [],
  title,
  content,
  description,
  avatars,
  href,
  playLink,
  postTags = [],
  compact = false,
  priority = false,
}) => {
  const overview = compact ? "" : getOverview(content);
  const whyItStandsOut = compact ? "" : getWhyItStandsOut(content);
  const workPoints = compact ? [] : getWorkPoints(content);

  const hasMeta =
    avatars?.length > 0 ||
    description?.trim() ||
    overview ||
    whyItStandsOut ||
    workPoints.length > 0 ||
    playLink ||
    postTags.length > 0;

  return (
    <Column fillWidth gap="l" paddingY="48">
      {/* CAROUSEL */}
      <Column
        style={{
          width: "100%",
          maxWidth: "800px",
          margin: "0 auto",
          overflow: "hidden",
          borderRadius: "20px",
          position: "relative",
          aspectRatio: "16 / 9",
        }}
      >
        <div style={{ height: "100%" }}>
          <Carousel
            priority={priority}
            sizes="(max-width: 960px) 100vw, 960px"
            items={images.map((image) => ({
              slide: image,
              alt: title,
            }))}
          />
        </div>
      </Column>

      {/* TITLE + TAGS + DESCRIPTION (VERTICAL STACK) */}
      <Column gap="12" fillWidth>
        <Heading
          as="h2"
          wrap="balance"
          variant="display-strong-l"
          style={{
            fontSize: compact ? "2.05rem" : "2.4rem",
            lineHeight: 1.05,
            margin: 0,
          }}
        >
          <Link href={href} style={{ color: "inherit" }}>
            {title}
          </Link>
        </Heading>

        {postTags.length > 0 && (
          <Flex gap="8" wrap>
            {postTags.map((tag) => (
              <Text
                key={tag}
                variant="body-default-xs"
                onBackground="neutral-strong"
                style={{
                  padding: "7px 13px",
                  borderRadius: "999px",
                  background: "rgba(120, 170, 255, 0.12)",
                  border: "1px solid rgba(120, 170, 255, 0.2)",
                }}
              >
                {tag}
              </Text>
            ))}
          </Flex>
        )}

        {description?.trim() && (
          <Text
            wrap="pretty"
            variant="body-default-m"
            onBackground="neutral-weak"
            style={{ lineHeight: 1.7 }}
          >
            {description}
          </Text>
        )}
      </Column>

      {/* META SECTIONS */}
      {hasMeta && (
        <Column gap="20">
          {!compact && avatars?.length > 0 && <AvatarGroup avatars={avatars} size="m" reverse />}

          {overview && (
            <Column
              gap="8"
              style={{
                padding: "14px 16px",
                borderRadius: "16px",
                background: "var(--chip-fill)",
                border: "1px solid var(--card-border)",
              }}
            >
              <Text
                variant="body-default-xs"
                style={{
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--card-label)",
                }}
              >
                Overview
              </Text>

              <Text variant="body-default-s" onBackground="neutral-strong">
                {overview}
              </Text>
            </Column>
          )}

          {workPoints.length > 0 && (
            <Column
              gap="8"
              style={{
                padding: "14px 16px",
                borderRadius: "16px",
                background: "var(--chip-fill)",
                border: "1px solid var(--card-border)",
              }}
            >
              <Text
                variant="body-default-xs"
                style={{
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--card-label)",
                }}
              >
                What I worked on
              </Text>

              <Column gap="8">
                {workPoints.map((point) => (
                  <Flex key={point} gap="8">
                    <Text style={{ color: "var(--card-label)" }}>✦</Text>
                    <Text variant="body-default-s">{point}</Text>
                  </Flex>
                ))}
              </Column>
            </Column>
          )}

          {whyItStandsOut && (
            <Column
              gap="8"
              style={{
                padding: "14px 16px",
                borderRadius: "16px",
                background: "rgba(88, 166, 255, 0.08)",
                border: "1px solid rgba(88, 166, 255, 0.2)",
              }}
            >
              <Text
                variant="body-default-xs"
                style={{
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--card-label)",
                }}
              >
                Why it stands out
              </Text>

              <Text variant="body-default-s">{whyItStandsOut}</Text>
            </Column>
          )}

          {playLink && (
            <SmartLink href={playLink}>
              <Flex
                gap="8"
                style={{
                  padding: "12px 18px",
                  borderRadius: "999px",
                  background: "rgba(88, 166, 255, 0.18)",
                  border: "1px solid rgba(88, 166, 255, 0.45)",
                  alignItems: "center",
                  width: "fit-content",
                }}
              >
                <Text>Play In Browser</Text>
                <Text>▶</Text>
              </Flex>
            </SmartLink>
          )}
        </Column>
      )}
    </Column>
  );
};
