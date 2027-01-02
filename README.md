### What Is This

This is the Infrastructure-as-Code of an AWS Micro Service which processes automated session text message reminders for students enrolled in tutoring with MathPracs.

You can learn more about MathPracs at https://mathpracs.com

### How Does It Work

This uses the power of AWS Cloud Development Kit (CDK) to create the following infrastructure:

1. AWS CodePipeline to manage automatic deployments (Beta then Prod) whenever a commit is pushed to GitHub.
2. AWS Lambda Function - https://github.com/ahsanjkhan/MathPracsSessionRemindersLambda
3. AWS DynamoDB Table
4. AWS EventBridge Scheduler
5. AWS CloudWatch Alarm, named after the session reminders Lambda, that goes off when that Lambda reports any failure. It notifies an AWS SNS Topic, whose alarm notifier Lambda posts to Discord with a link to the Lambda's logs. There is one alarm per Lambda, not one per failure reason, because AWS charges for every alarm; a new kind of failure needs no new alarm
6. Cross-stack imports from MathPracsPaymentRemindersCDK (Twilio API Secrets) and MathPracs-TutoringManagement-CDK (DynamoDB Tables, Discord Secrets, the default student phone numbers SSM Parameter)

### What Are The Components

AWS CodePipeline, AWS Lambda, AWS DynamoDB, AWS EventBridge Scheduler, AWS SecretsManager, AWS SSM Parameter Store, AWS CloudWatch, AWS SNS, AWS SQS, Twilio API, Discord API.

### Multi-Account Pipeline

The pipeline deploys to **Beta** (655383751455) first, then **Prod** (786802935034). Both accounts are in `us-east-1`.

CodePipeline limits the input of a CloudFormation deploy step to 256 MB, and CDK Pipelines by default gives those steps the whole synth output, every bundled Lambda included. So a `StripAssets` step in the Assets stage copies the synth output without its `asset.*` bundles into a `Templates` artifact, and the Beta and Prod deploy steps read their templates from that; the Assets stage still uploads the bundles from the full synth output. This is the same design as MathPracsWebAppCDK's pipeline and the CDK proposal (https://github.com/aws/aws-cdk/issues/9917, https://github.com/aws/aws-cdk/pull/38954); if CDK ships it as a `templateOnlyDeployArtifact` setting, switch to that. The unit tests (`npm test`) check the deploy steps never read the full synth output; the pipeline runs them before `cdk synth` and stops before Beta if any fail.

### How To Deploy

Raising a Pull Request for commits on a feature branch, getting it approved, and squashing and merging into `main` on either this repo or [MathPracsSessionRemindersLambda](https://github.com/ahsanjkhan/MathPracsSessionRemindersLambda) automatically triggers the CodePipeline, which deploys the changes.

#### First-Time Setup (New AWS Account)

1. **Install Node.js** (version 20), **AWS CLI**, and **Finch** (`brew install finch && finch vm init && finch vm start`)

2. **Bootstrap CDK in the new account** (with new account creds exported):
   ```bash
   npx cdk bootstrap aws://<NEW_ACCOUNT_ID>/us-east-1 \
     --trust <PIPELINE_ACCOUNT_ID> \
     --cloudformation-execution-policies arn:aws:iam::aws:policy/AdministratorAccess
   ```

3. **Connect GitHub to the pipeline account** (with pipeline/prod account creds exported). Done once per pipeline account and shared by every MathPracs pipeline, so skip it if `/mathpracs/github-connection-arn` already exists:
   - AWS Console → **Developer Tools → Settings → Connections → Create connection** → GitHub, name it `MathPracs-GitHub-Connection`, and install the AWS Connector for GitHub app with access to the MathPracs repos. Wait until its status is **Available**.
   - Store its ARN where the pipeline stacks read it:
     ```bash
     aws ssm put-parameter --name /mathpracs/github-connection-arn --type String --value <CONNECTION_ARN>
     ```

4. **Deploy the pipeline stack** (with pipeline/prod account creds exported):
   ```bash
   npm install
   CDK_DOCKER=finch npx cdk deploy MathPracsSessionRemindersPipelineStack
   ```

After this, all future changes are deployed automatically via the pipeline.

#### Stack Dependencies

This stack imports shared resources from other stacks. **Deploy in this order:**

1. **[MathPracs-TutoringManagement-CDK](https://github.com/ahsanjkhan/MathPracs-TutoringManagement-CDK)** — Sessions, StudentsV2, StudentsMetadataV2, TutorsV2, TutorsMetadataV2 DynamoDB Tables, Discord Secrets, the default student phone numbers SSM Parameter
2. **[MathPracsPaymentRemindersCDK](https://github.com/ahsanjkhan/MathPracsPaymentRemindersCDK)** — Twilio API Secrets (`MathPracs-ApiSecrets-Arn`)

Both must be deployed in the target account before this stack.

#### Post-Deploy: No Additional Secrets Needed

This stack uses secrets and an SSM parameter created by the upstream stacks (Twilio from PaymentReminders, Discord and the default student phone numbers from TutoringManagement). Nothing else needs to be filled in.

#### Manual Deployments (Avoid if possible)
1. Make changes on feature branch.
2. Commit those changes and raise Pull Request as usual.
3. Deploy the changes directly:
   ```bash
   CDK_DOCKER=finch npx cdk deploy MathPracsSessionRemindersStack
   ```

### Useful Commands

- `CDK_DOCKER=finch npx cdk diff` - Compare deployed stack with current state
- `CDK_DOCKER=finch npx cdk synth` - Emit the synthesized CloudFormation template
- `CDK_DOCKER=finch npx cdk deploy` - Deploy with Finch Docker support
- `CDK_DOCKER=finch npx cdk destroy` - Destroy the stack # DANGEROUS!!
- `finch vm status` - See Finch VM Status
- `finch vm stop` - Stop Finch VM

### EventBridge Automation

The stack includes an EventBridge rule that automatically triggers the Lambda every 3 minutes to check for upcoming sessions and send reminders.
