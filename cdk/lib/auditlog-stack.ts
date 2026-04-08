// TODO: Implement AuditLog CDK stack (issue #1 scaffolding)
// This stack will provision:
//   - EventBridge rule routing audit log events to the save-auditlog Lambda
//   - Lambda function (save-auditlog) with RDS VPC access and DB credentials via env vars
//   - IAM role for the Lambda with RDS connectivity permissions
