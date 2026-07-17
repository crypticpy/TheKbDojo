import React from "react";
import { Box, Text, useColorModeValue } from "@chakra-ui/react";
import Slider from "react-slick";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import { Source } from "../../types";
import SourceCard from "../SourceCard";

const carouselSettings = {
  dots: true,
  infinite: false,
  speed: 500,
  slidesToShow: 2, // Show 2 cards at a time
  slidesToScroll: 2,
  responsive: [
    {
      breakpoint: 768, // Adjust for smaller screens
      settings: {
        slidesToShow: 1,
        slidesToScroll: 1,
      },
    },
  ],
};

interface SourcesCarouselProps {
  modalSources: Source[];
  cardHoverBg: string;
  flexBg: string;
  validIconColor: string;
  invalidIconColor: string;
  subtleTextColor: string;
}

/** Sources section (heading + react-slick carousel) shown when sources exist. */
const SourcesCarousel: React.FC<SourcesCarouselProps> = ({
  modalSources,
  cardHoverBg,
  flexBg,
  validIconColor,
  invalidIconColor,
  subtleTextColor,
}) => {
  return (
    <Box mt={4} pt={4} borderTopWidth="1px">
      <Text fontWeight="bold" mb={3}>
        Sources: {modalSources.length} reference
        {modalSources.length !== 1 ? "s" : ""}
      </Text>

      {/* react-slick Carousel */}
      <Box className="source-carousel" px={6} minHeight="100px">
        {/* Add padding for arrows */}
        {/* Render Slider unconditionally, it handles empty data */}
        <Slider {...carouselSettings}>
          {modalSources.map((source, index) => (
            <Box key={index} px={2}>
              <SourceCard
                source={source}
                cardHoverBg={cardHoverBg}
                flexBg={flexBg}
                validIconColor={validIconColor}
                invalidIconColor={invalidIconColor}
                subtleTextColor={subtleTextColor}
              />
            </Box>
          ))}
        </Slider>

        {/* Optional: Show placeholder text if no sources */}
        {modalSources.length === 0 && (
          <Text
            fontSize="sm"
            color={useColorModeValue("gray.500", "gray.400")}
            textAlign="center"
            py={4}
          >
            No sources found.
          </Text>
        )}
      </Box>
    </Box>
  );
};

export default SourcesCarousel;
