/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { OmniVideoGenerator, GeneratedVideoItem } from './OmniVideoGenerator';

// Backward compatible export aliasing VeoVideoGenerator to OmniVideoGenerator
export type { GeneratedVideoItem };
export { OmniVideoGenerator };
export const VeoVideoGenerator = OmniVideoGenerator;
export default OmniVideoGenerator;
