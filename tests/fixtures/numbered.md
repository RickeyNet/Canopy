# Rotate the storage key

You need **Contributor** on the subscription.

1. Sign in to the portal
   - Use your admin account.
2. Run the rotation command:

   ```bash
   # 1. this is a comment, not a step
   1. neither is this
   az storage account keys renew --key primary
   ```

3. Check the result,
which the docs wrap onto two lines.

   | Setting | Value |
   | --- | --- |
   | Retention | 30 days |

## Clean up

4. Tell the team

   ````md
   ```
   1. nested fence
   ```
   ````
