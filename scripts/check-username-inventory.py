"""Read-only AWS CLI preflight. No usernames, pool IDs, or credentials in output.
Usage: python scripts/check-username-inventory.py <existing-user-pool-id>
Run while member issuance is paused; use an authorized operator's AWS session.
"""
import collections,json,re,subprocess,sys
if len(sys.argv)!=2:raise SystemExit("Supply existing Cognito user pool ID.")
pool=sys.argv[1]
def aws(operation):
    p=subprocess.run(["aws","cognito-idp",operation,"--region","ap-southeast-2","--user-pool-id",pool,"--output","json","--no-cli-pager"],capture_output=True,text=True)
    if p.returncode:raise SystemExit("AWS read failed; do not deploy.")
    return json.loads(p.stdout)
settings=aws("describe-user-pool")["UserPool"]
users=aws("list-users")["Users"]
names=[u["Username"] for u in users]
folded=collections.Counter(n.lower() for n in names)
mixed=sum(n!=n.lower() for n in names)
invalid=sum(not re.fullmatch(r"[A-Za-z0-9_.@+-]{1,100}",n) for n in names)
collisions=sum(v>1 for v in folded.values())
print(json.dumps(dict(case_sensitive=settings.get("UsernameConfiguration",{}).get("CaseSensitive",True),total=len(names),mixed_case=mixed,unsupported=invalid,collision_groups=collisions)))
if mixed or invalid or collisions or not names:raise SystemExit("STOP: existing identities require review; do not merge.")
print("PASS: lowercase normalization compatible with the current inventory. Keep new account creation lowercase.")
