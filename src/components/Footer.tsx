import { person, social } from "@/resources";
import { Column, Icon, IconButton, Row, Text } from "@once-ui-system/core";
import styles from "./Footer.module.scss";
import { TemplateCredit } from "./TemplateCredit";

export const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <Row
      as="footer"
      className={styles.footer}
      fillWidth
      paddingY="24"
      horizontal="center"
      s={{ direction: "column" }}
    >
      <Row
        className={styles.mobile}
        maxWidth="m"
        fillWidth
        paddingX="16"
        paddingY="12"
        gap="20"
        horizontal="between"
        vertical="center"
        s={{
          direction: "column",
          horizontal: "center",
          align: "center",
        }}
      >
        <Column gap="4">
          <Text variant="body-default-s" onBackground="neutral-weak">
            © {currentYear} {person.name}
          </Text>
          <Text variant="body-default-xs" onBackground="neutral-weak">
            <TemplateCredit />
          </Text>
        </Column>

        <Row gap="16" vertical="center" horizontal="center">
          {social.map(
            (item) =>
              item.link && (
                <IconButton
                  key={item.name}
                  href={item.link}
                  tooltip={item.name}
                  aria-label={item.name}
                  size="l"
                  variant="ghost"
                >
                  <Icon name={item.icon} size="l" />
                </IconButton>
              ),
          )}
        </Row>
      </Row>
    </Row>
  );
};
