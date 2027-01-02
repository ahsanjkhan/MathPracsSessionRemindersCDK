import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { MathPracsSessionRemindersStack } from '../lib/mathpracs-session-reminders-stack';

const app = new cdk.App({ context: { 'aws:cdk:bundling-stacks': [] } });
const stack = new MathPracsSessionRemindersStack(app, 'MathPracsSessionRemindersStack', { env: { account: '655383751455', region: 'us-east-1' } });
const template = Template.fromStack(stack);

test('lets the session reminders Lambda read only the default student phone numbers parameter', () => {
  const importedName = { 'Fn::ImportValue': 'MathPracs-DefaultStudentPhoneNumbers-Name' };

  template.hasResourceProperties('AWS::Lambda::Function', {
    Environment: { Variables: Match.objectLike({ DEFAULT_STUDENT_PHONE_NUMBERS_SSM_NAME: importedName }) },
  });
  template.hasResourceProperties('AWS::IAM::Policy', {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Action: 'ssm:GetParameter',
          Resource: { 'Fn::Join': ['', ['arn:aws:ssm:us-east-1:655383751455:parameter', importedName]] },
        }),
      ]),
    },
  });
});

test('has one alarm, for any failure the session reminders Lambda reports', () => {
  template.resourceCountIs('AWS::CloudWatch::Alarm', 1);
  template.hasResourceProperties('AWS::CloudWatch::Alarm', {
    AlarmName: 'mathpracs-session-reminder',
    Namespace: 'MathPracs/SessionReminders',
    MetricName: 'Failures',
    Dimensions: [{ Name: 'FunctionName', Value: 'mathpracs-session-reminder' }],
    Threshold: 1,
    AlarmActions: [{ Ref: Match.stringLikeRegexp('^SessionRemindersAlarmTopic') }],
  });
});
