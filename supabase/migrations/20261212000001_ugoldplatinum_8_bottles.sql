-- UGoldPlatinum upgrade is 8 bottles (Gold 3 + 8 = Platinum 11), not 7. Price is unchanged.
-- Only the catalog changes: sales already encoded keep the bottle count saved with them.
update public.sku_prices
set bottle_count = 8,
    label = case when label = 'UGoldPlatinum (7 bottles)' then 'UGoldPlatinum (8 bottles)' else label end
where package_type = 'UGOLDPLATINUM';
