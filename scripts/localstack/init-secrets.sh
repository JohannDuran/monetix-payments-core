#!/usr/bin/env bash
set -euo pipefail

SECRET_NAME="${ACQUIRER_SECRET_NAME:-monetix/prod/payments/acquirer}"
REGION="${AWS_REGION:-mx-central-1}"
SECRET_PAYLOAD='{"provider":"sandbox_acquirer","apiKey":"sandbox_local_acquirer_key","webhookSecret":"sandbox_local_webhook_secret"}'

if awslocal secretsmanager describe-secret --secret-id "$SECRET_NAME" --region "$REGION" >/dev/null 2>&1; then
  awslocal secretsmanager put-secret-value \
    --secret-id "$SECRET_NAME" \
    --secret-string "$SECRET_PAYLOAD" \
    --region "$REGION" >/dev/null
else
  awslocal secretsmanager create-secret \
    --name "$SECRET_NAME" \
    --secret-string "$SECRET_PAYLOAD" \
    --region "$REGION" >/dev/null
fi

echo "LocalStack secret '$SECRET_NAME' initialized in region '$REGION'."
