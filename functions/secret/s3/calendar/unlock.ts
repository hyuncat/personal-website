import { checkCode } from '../../../api/secret'

export const onRequestPost = (context: Parameters<typeof checkCode>[0]) =>
  checkCode(context, 'gift')
