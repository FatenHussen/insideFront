/** The signed-in staff member's own account (§6). */
import { call, post } from '../transport';
import { authorize, delay, fail, invalid } from '../mock/kit';

export interface AccountApi {
  changePassword(input: { current_password: string; password: string; password_confirmation: string }): Promise<{ password_changed: true; reauthentication_required: true }>;
  acceptInvitation(input: { token: string; password: string; password_confirmation: string }): Promise<{ invitation_accepted: true; username: string; mfa_enrollment_required: true }>;
}

export const accountHttp: AccountApi = {
  changePassword: (input) => post('/auth/password/change', input),
  acceptInvitation: (input) => call('POST', '/auth/invitations/accept', { body: input, anonymous: true }),
};

export const accountMock: AccountApi = {
  async changePassword(input) {
    authorize();
    await delay();
    if (!input.current_password) invalid('current_password', 'The current password field is required.');
    if (input.password.length < 12) invalid('password', 'The password must be at least 12 characters.');
    if (input.password !== input.password_confirmation) invalid('password_confirmation', 'The password confirmation does not match.');
    return { password_changed: true, reauthentication_required: true };
  },
  async acceptInvitation(input) {
    await delay();
    if (!input.token) invalid('token', 'The token field is required.');
    if (input.password.length < 12) invalid('password', 'The password must be at least 12 characters.');
    if (input.password !== input.password_confirmation) invalid('password_confirmation', 'The password confirmation does not match.');
    if (input.token === 'expired') fail(422, 'STAFF_INVITATION_EXPIRED');
    if (input.token.length < 8) fail(422, 'STAFF_INVITATION_INVALID');
    return { invitation_accepted: true, username: 'invited', mfa_enrollment_required: true };
  },
};
