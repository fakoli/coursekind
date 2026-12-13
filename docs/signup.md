# Join a hosted CourseKind class

A hosted installation uses Anvil Connect invitations. Ask the operator for the CourseKind address and an invitation to your email. If you already use Connect, ask for CourseKind access on that account. The local development app has a separate registration form.

## Set up your sign-in

1. Look for **[Anvil Connect] Reset your password**. A new account starts without a usable password, so the first setup email uses the reset flow. Use the username in the message. Check the sender and authentication domain with the operator if you did not expect an invitation.
2. Follow the setup link on the trusted sign-in site. Enter and confirm your new password. The link expires. If the link is old or already used, request a fresh one through the sign-in page. Never forward the link, a code or a password.
3. Open the CourseKind address supplied by the operator and sign in. If asked to register a second factor, choose **Methods**. Select a security key or **Time-based One-Time Password**, then **Register device**. In settings choose **Add** for the method you want.
4. Check for **[Anvil Connect] Confirm your identity**. Enter the code in the same browser window and select **Verify**. Follow the device prompts. For an authenticator app, scan the QR code on your own device and enter the current code. Keep your enrollment details private.
5. Return to CourseKind, complete sign-in and review the OpenID Connect consent request if it appears. Confirm the application and permissions before accepting. On the dashboard select **Engineering interview practice**. Open **Speech Lab companion**, make a prediction and try the first quiz. You can schedule a [one-week check](product/teach-back.md) from your results.

## If you get stuck

| What happened | What to do |
| --- | --- |
| No email | Check spam and filters, then confirm the address with the operator. Never post your email or setup link in a public issue. |
| Password accepted, course access denied | Ask the operator to verify the CourseKind member grant for your existing username. Changing a password cannot add access. |
| The verification code expired | Restart verification in the same browser and use the newest message. |
| CourseKind reports a changed session | Select **Reload session** and sign in again. An expired tab cannot recover unsaved answers. |

## Manage invitations in CourseKind

1. Sign in with the CourseKind **admin** role and open **Admin**. If you cannot see Invitations, ask the operator to check the [host configuration](operations.md#enable-invitation-administration) and your resource role.
2. Enter one new learner's email. Check the spelling before selecting **Send invitation**. Connect creates a CourseKind member and requests a password setup email. This briefly restarts the sign-in service. Give the learner your CourseKind address separately.
3. Search by email or select **Refresh**. The list also refreshes every 30 seconds while open. **Sending** means setup is running. **Pending** means the email was requested. **Accepted** records the first successful CourseKind session check. It tells you nothing about course progress.
4. Select **Revoke access** and confirm the address to block the next CourseKind request, even from an existing session. A learner may still see a page already loaded or complete an in-flight request. Setup links and Connect accounts remain valid. **Restore access** reopens CourseKind for a learner who still has a Connect grant. Saved work and the original first sign-in date remain.

This list covers invitations made here. Ask the Connect operator about existing accounts and invitations issued from the command line. For an unconfirmed invitation, select **Check setup** to verify the existing identity without resending email. If verification fails, contact the Connect operator. Use access controls when available.

## Invite a learner as an operator

Run the command on the Connect identity host with an authorized operator account. The manager must support email setup, named resource roles and the explicit manifest option. Configure SMTP in Connect and verify the sending domain before inviting people. CourseKind uses the existing sender. No SMTP key belongs in the CourseKind environment or browser.

From a trusted checkout install the reviewed [operator script](../scripts/invite_learner.py) under root ownership. It uses the host Python standard library. Do not grant the application container administrative access.

```sh
sudo install -d -m 0755 -o root -g root /opt/coursekind
sudo install -m 0755 -o root -g root scripts/invite_learner.py /opt/coursekind/invite_learner.py
sudo /usr/bin/python3 -I /opt/coursekind/invite_learner.py learner01 --email learner@example.org
```

Replace both examples with the intended new username and address. The preview checks email delivery mode and a single CourseKind member grant. Check the recipient before adding `--confirm` to the same command. Confirmation repeats the preview and can briefly restart Authelia, interrupting sign-in. Restrict access to process and audit logs because the command arguments include the address.

```sh
sudo /usr/bin/python3 -I /opt/coursekind/invite_learner.py learner01 --email learner@example.org --confirm
```

Give the learner the CourseKind address separately. The setup message directs them to the identity provider. The app creates their private profile at the first authenticated API request. Settings shows a generated learner alias. Sign-in and account recovery use the address held by Connect.

## Verify delivery and recover

A successful command confirms the manager requested mail and applied the grant. Verify delivery in the intended mailbox. For a release test, use an isolated test address. Check the setup message, password change confirmation, second-factor verification and the exact member grant separately. Verify a signed-in learner can open a lesson. Confirm the signed-out API refuses access. Revoke test access afterwards.

If a preview reports an unexpected account or mail change, stop and inspect both before confirming. Treat a timeout, malformed reply or failure after confirmation as an uncertain write. Check the account, sender delivery records and active grants before any retry. A setup email can arrive before access provisioning finishes. Never re-create an existing account or reset a working password to repair grants. Have the Connect administrator reconcile the intended access while preserving existing grants. The manager's access replacement command can revoke other access.

See [identity contracts](contracts.md), [hosting and recovery](operations.md) and [private reporting](../SECURITY.md).
