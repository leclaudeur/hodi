import type express from 'express'
import type { ProfileKind } from '../db/profile-store.ts'

// The profile a request is for, set by the app's middleware.
export const profileIdOf = (response: express.Response) => response.locals.profileId as number

// Whether that profile is the server admin's own: the account that set Hodi up. What the app shows it, such as the
// step that asks for « Validation en deux étapes ».
export const isServerAdminProfile = (response: express.Response) => response.locals.serverAdmin === true

// Whether the request carries the server admin's powers: until « Validation en deux étapes » is on, that admin is an
// adult like any other, everywhere.
export const isServerAdminOf = (response: express.Response) =>
  isServerAdminProfile(response) && response.locals.twoFactorMissing !== true

// The kind of the profile a request is for: an adult is a parent of the household's young profiles.
export const kindOf = (response: express.Response) => (response.locals.kind as ProfileKind | undefined) ?? 'adult'
export const isParentOf = (response: express.Response) => kindOf(response) === 'adult'
