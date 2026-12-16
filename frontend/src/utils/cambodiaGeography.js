function createLocation(code, nameKh, nameEn, level, parentId) {
    const id = String(code || '');
    return {
        id,
        code: id,
        name: nameKh || nameEn || '',
        nameKh: nameKh || '',
        nameEn: nameEn || '',
        level,
        ...(parentId ? { parentId } : {}),
    };
}

export function buildCambodiaGeographyIndex(geographicalList) {
    const locationById = new Map();
    const locationsByParentId = new Map();
    const provinceLocations = [];
    const villageRows = [];

    const addLocation = (location) => {
        locationById.set(location.id, location);
        if (location.parentId) {
            const siblings = locationsByParentId.get(location.parentId) || [];
            siblings.push(location);
            locationsByParentId.set(location.parentId, siblings);
        }
    };

    (geographicalList?.provinces || []).forEach((province) => {
        const provinceLocation = createLocation(
            province.province_code,
            province.province_kh,
            province.province_en,
            'province',
        );
        provinceLocations.push(provinceLocation);
        addLocation(provinceLocation);

        (province.districts || []).forEach((district) => {
            const districtLocation = createLocation(
                district.district_code,
                district.district_kh,
                district.district_en,
                'district',
                provinceLocation.id,
            );
            addLocation(districtLocation);

            (district.communes || []).forEach((commune) => {
                const communeLocation = createLocation(
                    commune.commune_code,
                    commune.commune_kh,
                    commune.commune_en,
                    'commune',
                    districtLocation.id,
                );
                addLocation(communeLocation);

                (commune.villages || []).forEach((village) => {
                    const villageLocation = createLocation(
                        village.village_code,
                        village.village_kh,
                        village.village_en,
                        'village',
                        communeLocation.id,
                    );
                    addLocation(villageLocation);
                    villageRows.push({
                        province: provinceLocation,
                        district: districtLocation,
                        commune: communeLocation,
                        village: villageLocation,
                    });
                });
            });
        });
    });

    const buildTree = (locations) => locations.map((location) => ({
        ...location,
        children: buildTree(locationsByParentId.get(location.id) || []),
    }));

    return {
        locationById,
        locationsByParentId,
        provinceLocations,
        villageRows,
        locationTree: buildTree(provinceLocations),
    };
}

let geographyIndexPromise;

export function loadCambodiaGeographyIndex() {
    if (!geographyIndexPromise) {
        geographyIndexPromise = import('../json/CambodiaGeographicalList2025.json')
            .then(({ default: geographicalList }) => buildCambodiaGeographyIndex(geographicalList))
            .catch((error) => {
                geographyIndexPromise = null;
                throw error;
            });
    }
    return geographyIndexPromise;
}

export function filterCambodiaVillages(
    rows,
    { provinceCode = '', districtCode = '', communeCode = '', villageCode = '', query = '' } = {},
) {
    const normalizedQuery = String(query).trim().toLocaleLowerCase();
    return (Array.isArray(rows) ? rows : []).filter((row) => {
        if (provinceCode && row.province.code !== provinceCode) return false;
        if (districtCode && row.district.code !== districtCode) return false;
        if (communeCode && row.commune.code !== communeCode) return false;
        if (villageCode && row.village.code !== villageCode) return false;
        if (!normalizedQuery) return true;

        return [row.province, row.district, row.commune, row.village].some((location) => (
            [location.nameKh, location.nameEn, location.code]
                .some((value) => String(value).toLocaleLowerCase().includes(normalizedQuery))
        ));
    });
}

export function summarizeCambodiaProvinces(rows) {
    const summaries = new Map();
    (Array.isArray(rows) ? rows : []).forEach(({ province, district, commune }) => {
        if (!summaries.has(province.code)) {
            summaries.set(province.code, {
                province,
                districtCodes: new Set(),
                communeCodes: new Set(),
                villageCount: 0,
            });
        }
        const summary = summaries.get(province.code);
        summary.districtCodes.add(district.code);
        summary.communeCodes.add(commune.code);
        summary.villageCount += 1;
    });

    return Array.from(summaries.values()).map((summary) => ({
        province: summary.province,
        districtCount: summary.districtCodes.size,
        communeCount: summary.communeCodes.size,
        villageCount: summary.villageCount,
    }));
}

export function filterCambodiaLocationTree(
    locations,
    { provinceCode = '', districtCode = '', communeCode = '', villageCode = '', query = '' } = {},
) {
    const normalizedQuery = String(query).trim().toLocaleLowerCase();
    const matchesQuery = (location) => (
        !normalizedQuery
        || [location.nameKh, location.nameEn, location.code]
            .some((value) => String(value).toLocaleLowerCase().includes(normalizedQuery))
    );

    const filterLocations = (nodes, matchedByAncestor = false) => (Array.isArray(nodes) ? nodes : []).flatMap((location) => {
        if (provinceCode && location.level === 'province' && location.code !== provinceCode) return [];
        if (districtCode && location.level === 'district' && location.code !== districtCode) return [];
        if (communeCode && location.level === 'commune' && location.code !== communeCode) return [];
        if (villageCode && location.level === 'village' && location.code !== villageCode) return [];

        const matches = matchedByAncestor || matchesQuery(location);
        const children = filterLocations(location.children, matches);
        if (!matches && children.length === 0) return [];
        return [{ ...location, children }];
    });

    return filterLocations(locations);
}
