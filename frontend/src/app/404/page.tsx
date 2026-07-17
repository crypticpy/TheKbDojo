"use client";
import { Box, Button, Heading, Text } from "@chakra-ui/react";
import Link from "next/link";

export default function NotFoundPage() {
  return (
    <Box textAlign="center" py={20} px={6}>
      <Heading as="h1" size="2xl" mb={2}>
        404
      </Heading>
      <Text color="gray.500" mb={6}>
        The page you are looking for does not exist.
      </Text>
      <Button as={Link} href="/" colorScheme="blue">
        Go Home
      </Button>
    </Box>
  );
}
