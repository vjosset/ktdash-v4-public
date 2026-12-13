export const GAME = {
  NAME: 'KTDash',
  DICE_BASIS: '6',
  ROOT_URL: 'https://ktdash.app'
} as const

// Uploaded portraits (killteams, rosters, ops) are cropped to these sizes,
// and they are the default size OG/Twitter metadata declares for images
export const PORTRAIT_SIZE = { width: 900, height: 600 } as const
export const PORTRAIT_THUMB_SIZE = { width: 225, height: 150 } as const

// Applies when a password is set; existing shorter passwords keep working
export const MIN_PASSWORD_LENGTH = 8
