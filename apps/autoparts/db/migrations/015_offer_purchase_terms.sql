-- Prices remain exact numeric SAR values. NULL means a price must be requested, never zero.
ALTER TABLE offers ALTER COLUMN price DROP NOT NULL;
-- quantity and price describe sale packs; pack size describes the physical purchasing volume.
ALTER TABLE offers ADD COLUMN sale_pack_quantity integer NOT NULL DEFAULT 1 CHECK(sale_pack_quantity BETWEEN 1 AND 999);
ALTER TABLE offers ADD COLUMN minimum_sale_packs integer NOT NULL DEFAULT 1 CHECK(minimum_sale_packs BETWEEN 1 AND 999);
ALTER TABLE offers ADD COLUMN part_kind text NOT NULL DEFAULT 'unspecified' CHECK(part_kind IN ('original','analog','unspecified'));

-- Optional declared identity: absence remains unknown outside the explicit synthetic fixture map.
ALTER TABLE offers ADD COLUMN item_condition text CHECK(item_condition IN ('new','used','remanufactured'));
ALTER TABLE offers ADD COLUMN sale_unit text CHECK(sale_unit IN ('piece','set'));
ALTER TABLE offers ADD COLUMN offer_variant text CHECK(length(trim(offer_variant)) BETWEEN 1 AND 200);
