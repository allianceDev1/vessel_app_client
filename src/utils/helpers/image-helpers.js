export const getDummyProfileImagePath = (name) => {
    const firstLetter = name?.charAt(0)?.toUpperCase();

    try {
        return firstLetter
            ? require(`../../assets/images/profile-tamp/${firstLetter}.png`)
            : require('../../assets/images/profile-tamp/common.png');
    } catch {
        return require('../../assets/images/profile-tamp/common.png');
    }
}

export const getUserProfileImagePath = (name, profileImage = null, size = 'small') => {
    if (profileImage) {
        if (typeof profileImage === 'string' && profileImage.trim()) {
            return profileImage.trim();
        }
        if (typeof profileImage === 'object') {
            const fallbackOrder = [size, 'medium', 'small', 'full'];
            for (const key of fallbackOrder) {
                if (typeof profileImage[key] === 'string' && profileImage[key].trim()) {
                    return profileImage[key].trim();
                }
            }
        }
    }

    return getDummyProfileImagePath(name);
}