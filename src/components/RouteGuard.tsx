"use client";

import { protectedRoutes } from "@/resources";
import { Button, Column, Flex, Heading, PasswordInput, Spinner } from "@once-ui-system/core";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Asks for the password on pages listed in `protectedRoutes`. Other pages render straight away. */
const RouteGuard = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname() ?? "/";

  if (protectedRoutes[pathname as keyof typeof protectedRoutes]) {
    return <PasswordGate key={pathname}>{children}</PasswordGate>;
  }

  return <>{children}</>;
};

function PasswordGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<"checking" | "locked" | "open">("checking");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/check-auth")
      .then((response) => response.ok)
      .catch(() => false)
      .then((authenticated) => {
        if (!cancelled) setStatus(authenticated ? "open" : "locked");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handlePasswordSubmit = async () => {
    const response = await fetch("/api/authenticate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);

    if (response?.ok) {
      setStatus("open");
      setError(undefined);
    } else {
      setError(
        response?.status === 401 ? "Incorrect password" : "Something went wrong. Try again.",
      );
    }
  };

  if (status === "open") return <>{children}</>;

  if (status === "checking") {
    return (
      <Flex fillWidth paddingY="128" horizontal="center">
        <Spinner />
      </Flex>
    );
  }

  return (
    <Column paddingY="128" maxWidth={24} gap="24" center>
      <Heading align="center" wrap="balance">
        This page is password protected
      </Heading>
      <Column fillWidth gap="8" horizontal="center">
        <PasswordInput
          id="password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          errorMessage={error}
        />
        <Button onClick={handlePasswordSubmit}>Submit</Button>
      </Column>
    </Column>
  );
}

export { RouteGuard };
