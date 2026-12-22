// Sing shows the score and the player. Edit adds the writing tools.
export type PhoneMode = 'sing' | 'edit';
// The sheet open over the score in Edit, or 'score' for none.
export type PhoneTab =
  'score' | 'neumes' | 'lyrics' | 'insert' | 'properties' | 'rules';
export type PhoneSignGroup =
  'common' | 'up' | 'down' | 'time' | 'fthora' | 'more';
// The signs added to a neume, as opposed to the neumes themselves.
export type PhoneMarkGroup = Extract<
  PhoneSignGroup,
  'time' | 'fthora' | 'more'
>;
export type PhoneMenuAction =
  | 'import-pdf'
  | 'print'
  | 'share-score'
  | 'share-pdf'
  | 'share-mp3'
  | 'share-mp4'
  | 'full-screen'
  | 'select-range'
  | 'playback-settings';
