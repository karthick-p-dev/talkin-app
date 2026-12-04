export const INTEREST_EMOJI: Record<string, string> = {
  Music: '🎵', Travel: '✈️', Tech: '💻', Food: '🍜', Movies: '🎬', Sports: '⚽', Books: '📚', Art: '🎨', Gaming: '🎮', Fitness: '💪',
  Photography: '📷', Fashion: '👗', Cooking: '🍳', Nature: '🌿', Dance: '💃', Pets: '🐶', Coffee: '☕', Languages: '🗣️', Anime: '🍥', Business: '💼',
};

export const interestEmoji = (name: string) => INTEREST_EMOJI[name] ?? '✨';
export const interestLabel = (name: string) => `${interestEmoji(name)} ${name}`;
