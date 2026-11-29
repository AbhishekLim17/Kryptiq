import './src/installCrypto'; // must run before anything uses crypto
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
