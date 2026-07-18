/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ADMIN_PASSWORD } from "../config";

/**
 * Validates the provided password against the configured administrator password.
 * @param password The input password string to check.
 * @returns true if the password is correct, false otherwise.
 */
export function verifyAdminPassword(password: string): boolean {
  return password === ADMIN_PASSWORD;
}
