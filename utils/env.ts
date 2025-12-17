
export const getEnv = (key: string): string | undefined => {
    try {
        // @ts-ignore
        return import.meta.env[key];
    } catch (e) {
        return undefined;
    }
};
