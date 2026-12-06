import { describe, it, expect } from "vitest";
import { CREDIT_PACKS, perPhotoPrice } from "@/lib/constants";

describe("constants", () => {
  describe("CREDIT_PACKS", () => {
    it("has correct credit values for each package", () => {
      expect(CREDIT_PACKS.starter.credits).toBe(20);
      expect(CREDIT_PACKS.growth.credits).toBe(60);
      expect(CREDIT_PACKS.premium.credits).toBe(120);
    });

    it("states each pack's restoration count in its features", () => {
      expect(CREDIT_PACKS.starter.features).toContain("20 photo restorations");
      expect(CREDIT_PACKS.growth.features).toContain("60 photo restorations");
      expect(CREDIT_PACKS.premium.features).toContain("120 photo restorations");
    });

    it("has correct prices in cents", () => {
      expect(CREDIT_PACKS.starter.price).toBe(999);
      expect(CREDIT_PACKS.growth.price).toBe(1999);
      expect(CREDIT_PACKS.premium.price).toBe(2999);
    });

    it("has display prices in EUR format", () => {
      expect(CREDIT_PACKS.starter.priceDisplay).toBe("€9.99");
      expect(CREDIT_PACKS.growth.priceDisplay).toBe("€19.99");
      expect(CREDIT_PACKS.premium.priceDisplay).toBe("€29.99");
    });

    it("shows each pack's price per photo in euros", () => {
      expect(perPhotoPrice(CREDIT_PACKS.starter)).toBe("€0.50");
      expect(perPhotoPrice(CREDIT_PACKS.growth)).toBe("€0.33");
      expect(perPhotoPrice(CREDIT_PACKS.premium)).toBe("€0.25");
    });
  });
});
