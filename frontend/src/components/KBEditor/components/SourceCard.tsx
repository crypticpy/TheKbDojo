import React from "react";
import {
  Card,
  CardBody,
  Flex,
  Text,
  Icon,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import { LinkIcon, WarningIcon } from "@chakra-ui/icons";
import { Source, SourceCardProps } from "../types"; // Import SourceCardProps

const SourceCard: React.FC<SourceCardProps> = ({
  source,
  cardHoverBg,
  flexBg,
  validIconColor,
  invalidIconColor,
  subtleTextColor,
}) => {
  const toast = useToast();

  // Validate URL
  let isValidUrl = true;
  try {
    // Test if URL is valid
    new URL(source.url);
  } catch (e) {
    console.warn(`Invalid source URL: ${source.url}`);
    isValidUrl = false;
  }

  const handleCardClick = () => {
    if (isValidUrl) {
      try {
        window.open(source.url, "_blank");
      } catch (e) {
        console.error(`Error opening URL: ${source.url}`, e);
        toast({
          title: "Error Opening Link",
          description: "Could not open the source URL. It may be invalid.",
          status: "error",
          duration: 3000,
        });
      }
    } else {
      toast({
        title: "Invalid URL",
        description: "This source has an invalid URL format.",
        status: "warning",
        duration: 3000,
      });
    }
  };

  // Theme colors are now passed as props
  return (
    <Card
      direction={{ base: "column", sm: "row" }}
      overflow="hidden"
      variant="outline"
      size="sm"
      transition="all 0.2s ease-in-out"
      _hover={{
        boxShadow: "md",
        bg: cardHoverBg,
        transform: isValidUrl ? "translateY(-2px)" : "none",
      }}
      onClick={handleCardClick}
      cursor={isValidUrl ? "pointer" : "not-allowed"}
      h="100%"
      opacity={isValidUrl ? 1 : 0.6}
    >
      <Flex align="center" justify="center" p={3} bg={flexBg} minW="50px">
        <Icon
          as={isValidUrl ? LinkIcon : WarningIcon}
          boxSize="20px"
          color={isValidUrl ? validIconColor : invalidIconColor}
        />
      </Flex>
      <CardBody py={2} px={3}>
        <Text
          fontWeight="medium"
          fontSize="sm"
          noOfLines={2}
          title={source.title || source.url}
        >
          {source.title || source.url}
        </Text>
        {isValidUrl && (
          <Text
            fontSize="xs"
            color={subtleTextColor}
            noOfLines={1}
            title={source.url}
          >
            {source.url.length > 30
              ? source.url.substring(0, 27) + "..."
              : source.url}
          </Text>
        )}
      </CardBody>
    </Card>
  );
};

export default SourceCard;
