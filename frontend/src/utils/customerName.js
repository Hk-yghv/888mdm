const isKhmerNameCharacter = (character) => {
    const codePoint = character.codePointAt(0);
    return (codePoint >= 0x1780 && codePoint <= 0x17D3) || codePoint === 0x17DD;
};

export function getCustomerNameFields(value) {
    const name = value.trim();
    if (!name) return {};

    const characters = Array.from(name);
    if (characters.every((character) => /\s/.test(character) || isKhmerNameCharacter(character))) {
        return { nameKh: name };
    }
    if (/^[a-zA-Z ]+$/.test(name)) {
        return { nameEn: name.replace(/\s+/g, ' ').trim().toUpperCase() };
    }
    return {};
}
