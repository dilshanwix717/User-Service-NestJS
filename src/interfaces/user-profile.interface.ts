/**
 * @file user-profile.interface.ts
 * @description TypeScript type contract for the user profile domain object.
 *
 * This interface matches the shape expected by the API Gateway's UserProfile
 * interface in `user-service.client.ts`. Field names use snake_case to match
 * the Gateway contract exactly.
 */

export interface UserProfile {
  /** UUID — set from Auth Service credential ID */
  id: string;

  /** User's email address (denormalized from Auth Service) */
  email: string;

  /** User's first name */
  first_name: string;

  /** User's last name */
  last_name: string;

  /** User's phone number (nullable) */
  phone: string | null;

  /** User's address (nullable) */
  address: string | null;

  /** Account status — lowercase: 'active' | 'suspended' | 'deleted' */
  status: string;

  /** Profile creation timestamp */
  created_at: Date;

  /** Profile last update timestamp */
  updated_at: Date;
}
