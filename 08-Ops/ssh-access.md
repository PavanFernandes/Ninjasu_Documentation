---
id: ""
type: how-to
status: active
apps: [backend, web]
module: "ops"
verified_against: "manual login test, 2026-12-11"
---

# SSH access to the production host

One EC2 host (Amazon Linux 2023, public `13.200.51.223`, private `172.31.12.75`) runs nginx, the backend container and the web container. Layout and incidents: memory note `reference_prod_ec2_disk_and_cert`.

## Daily use

```
ssh ninjasu
```

`~/.ssh/config` entry (the key file stays on the developer's machine, never in a repo):

```
Host ninjasu
    HostName 13.200.51.223
    User ec2-user
    IdentityFile C:/Users/<you>/.ssh/ninjasu-prod
```

The key has a passphrase. Type it once per session with the Windows ssh-agent: `ssh-add C:\Users\<you>\.ssh\ninjasu-prod`. A tool that cannot prompt (a script, an AI session) cannot use a passphrase-protected key, so run `ssh ninjasu` yourself.

This is production. Use read-only commands (`docker ps`, `df -h /`, logs) unless the change is planned.

## Add a developer's key (no old key needed)

1. On their machine: `ssh-keygen -t ed25519 -f ~/.ssh/ninjasu-prod -C "<name>-ninjasu"`, set a passphrase, copy the one-line `.pub`.
2. AWS Console (Ninjasu account) → EC2 → Instances → the prod host → Connect → **EC2 Instance Connect**. It opens as **root**, not `ec2-user`.
3. In that browser shell, append to the `ec2-user` file (not root's `~`):
   ```
   echo '<the .pub line>' >> /home/ec2-user/.ssh/authorized_keys
   chown -R ec2-user:ec2-user /home/ec2-user/.ssh
   chmod 700 /home/ec2-user/.ssh && chmod 600 /home/ec2-user/.ssh/authorized_keys
   ```
4. Use `>>`. The file also holds the two `ninjasu-ec2-keypair` keys that deploys and the original pem rely on; `>` would overwrite them.

If Connect times out, the security group does not allow port 22 from the Instance Connect range or the developer's IP.

## Remove a key

Delete that developer's line from `/home/ec2-user/.ssh/authorized_keys` (`sudo sed -i '/<name>-ninjasu/d' /home/ec2-user/.ssh/authorized_keys`), then confirm the two `ninjasu-ec2-keypair` lines remain.
