/*jshint esversion: 8 */
if (DRP === undefined) var DRP = {};
if (typeof CCSE == 'undefined')
    Game.LoadMod('https://klattmose.github.io/CookieClicker/CCSE.js');

//mod info
DRP.name = 'Rich Presence';
DRP.id = 'angelolz.drp';
DRP.author = 'angelolz';
DRP.version = 'v2.0.0';
DRP.gameVersion = '2.053';

//other global vars
let cycleIndex = -1;
let lastActivityPayload = '';
let lastActivitySentAt = 0;
let reconnectTimer = null;
const RECONNECT_DELAY = 1000;
const CYCLE_DELAY = 10000;
let connectionErrorNotified = false;

DRP.launch = function () {
    DRP.defaultConfig = {
        PRESTIGE_LONG_SCALE: 1,
        COOKIES_LONG_SCALE: 0,
        SMALL_ICON_MODE: 5
    };

    //initialize config
    DRP.config = DRP.defaultConfig;

    // save/load mod settings
    DRP.save = function () {
        return JSON.stringify(DRP.config);
    };
    DRP.load = function (str) {
        const settings = JSON.parse(str);

        //add new properties that don't exist in current settings
        Object.keys(DRP.defaultConfig).forEach((k) => {
            if (!settings.hasOwnProperty(k)) settings[k] = DRP.defaultConfig[k];
        });

        //delete properties in old settings that don't exist in default settings
        Object.keys(settings).forEach((k) => {
            if (!DRP.defaultConfig.hasOwnProperty(k)) delete settings[k];
        });

        DRP.config = settings;
    };

    DRP.init = function () {
        DRP.isLoaded = 1;
        DRP.replaceGameMenu();
        DRP.setupWebSocket();
    };

    //menu stuff here
    DRP.replaceGameMenu = function () {
        Game.customOptionsMenu.push(function () {
            CCSE.AppendCollapsibleOptionsMenu(DRP.name, DRP.getMenuString());
        });
    };

    DRP.getMenuString = function () {
        let m = CCSE.MenuHelper,
            str;
        str =
            '<div class="listing">' +
            m.ActionButton(
                'DRP.config.SMALL_ICON_MODE == 6 ? DRP.config.SMALL_ICON_MODE = 0 : DRP.config.SMALL_ICON_MODE++; Game.UpdateMenu();',
                DRP.smallIconSettingText(DRP.config.SMALL_ICON_MODE)
            ) +
            '<label>Toggle what information is displayed for the small icon of your Rich Presence.</label><br>' +
            m.ToggleButton(
                DRP.config,
                'PRESTIGE_LONG_SCALE',
                'RPC_PRESTIGE_LONG_SCALE',
                'Long Scale for Prestige Level',
                'Short Scale for Prestige Level',
                'DRP.toggle'
            ) +
            '<label>Change the scale setting for the Ascension information.</label><br>' +
            m.ToggleButton(
                DRP.config,
                'COOKIES_LONG_SCALE',
                'RPC_COOKIES_LONG_SCALE',
                'Long Scale for Cookie Info',
                'Short Scale for Cookie Info',
                'DRP.toggle'
            ) +
            '<label>Change the scale setting for the Total Cookies and CPS.</label><br>';

        str += '</div>';

        return str;
    };

    DRP.toggle = function (name, button, on, off, invert) {
        if (DRP.config[name]) {
            l(button).innerHTML = off;
            DRP.config[name] = 0;
        } else {
            l(button).innerHTML = on;
            DRP.config[name] = 1;
        }

        l(button).className =
            'option' + (DRP.config[name] ^ invert ? '' : ' off');
    };

    //websocket and update checker
    DRP.setupWebSocket = function () {
        DRP.connectWebSocket();
    };

    DRP.connectWebSocket = function () {
        DRP.ws = new WebSocket('ws://127.0.0.1:6969/');

        DRP.ws.onopen = function () {
            console.log('[rich presence] established connection to websocket!');
            DRP.wsCon = true;
            RECONNECT_DELAY = 1000;
            connectionErrorNotified = false;
            lastActivityPayload = '';
            Game.registerHook('check', sendData);
            Game.Notify(
                'Started Rich Presence Server!',
                `${DRP.version}`,
                [5, 5],
                6,
                false
            );
        };

        DRP.ws.onclose = function () {
            if (DRP.wsCon) lostConnection();
            else scheduleReconnect();
        };

        DRP.ws.onerror = function () {
            if (!connectionErrorNotified) {
                Game.Notify(
                    "Couldn't connect to Rich Presence Server!",
                    'Please check if the app is open.',
                    [1, 7]
                );
                connectionErrorNotified = true;
            }
        };
    };

    /*
		below are the helper functions for this mod

		!!!NOTE!!!: DRP.getScale and DRP.nFormat are functions that are from the
		Cookie Monster Mod, but are slightly modified. I appreciate the team behind the CM mod.
	*/

    DRP.getScale = function (index, useLong) {
        const longScale = [
            '',
            '',
            'Million',
            'Billion',
            'Trillion',
            'Quadrillion',
            'Quintillion',
            'Sextillion',
            'Septillion',
            'Octillion',
            'Nonillion',
            'Decillion',
            'Undecillion',
            'Duodecillion',
            'Tredecillion',
            'Quattuordecillion',
            'Quindecillion',
            'Sexdecillion',
            'Septendecillion',
            'Octodecillion',
            'Novemdecillion',
            'Vigintillion',
            'Unvigintillion',
            'Duovigintillion',
            'Trevigintillion',
            'Quattuorvigintillion',
        ];

        const shortScale = [
            '',
            '',
            'M',
            'B',
            'Tr',
            'Quadri',
            'Quint',
            'Sext',
            'Sept',
            'Oct',
            'Non',
            'Dec',
            'Undec',
            'Duodec',
            'Tredec',
            'Quattuordec',
            'Quindec',
            'Sexdec',
            'Septendec',
            'Octodec',
            'Novemdec',
            'Vigint',
            'Unvigint',
            'Duovigint',
            'Trevigint',
            'Quattuorvigint',
        ];

        return useLong ? longScale[index] : shortScale[index];
    };

    DRP.nFormat = function (num, useLong) {
        let val;

        if (num < 1000000) val = num.toLocaleString('en-US');
        else {
            const exponential = num.toExponential().toString();
            const amountOfTenPowerThree = Math.floor(
                exponential.slice(exponential.indexOf('e') + 1) / 3
            );
            val = (num / Number(`1e${amountOfTenPowerThree * 3}`)).toFixed(3);
            val += ' ' + DRP.getScale(amountOfTenPowerThree, useLong);
        }

        return val;
    };

    DRP.getDrops = function (season) {
        switch (season) {
            case 'halloween':
                return `${Game.GetHowManyHalloweenDrops()}/${Game.halloweenDrops.length} cookies`;
            case 'christmas':
                return `${Game.GetHowManySantaDrops()}/${Game.santaDrops.length} gifts and ${Game.GetHowManyReindeerDrops()}/${Game.reindeerDrops.length} cookies`;
            case 'valentines':
                return `${Game.GetHowManyHeartDrops()}/${Game.heartDrops.length} biscuits`;
            case 'easter':
                return `${Game.GetHowManyEggs()}/${Game.easterEggs.length} eggs`;
            case 'fools':
                //fools doesn't have any drops
                return 'Business. Serious Business.';
            default:
                return '';
        }
    };

    DRP.lumpType = function (type) {
        switch (type) {
            case 0:
                return 'normal';
            case 1:
                return 'bifurcated';
            case 2:
                return 'golden';
            case 3:
                return 'meaty';
            case 4:
                return 'caramelized';
        }
    };

    DRP.getSeasonName = function (season) {
        switch (season) {
            case 'christmas':
                return Game.seasons.christmas.name;
            case 'easter':
                return Game.seasons.easter.name;
            case 'fools':
                return Game.seasons.fools.name;
            case 'halloween':
                return Game.seasons.halloween.name;
            case 'valentines':
                return Game.seasons.valentines.name;
            default:
                return 'None';
        }
    };

    DRP.smallIconSettingText = function (mode) {
        switch (mode) {
            case 0:
                return 'Show Prestige Info';
            case 1:
                return 'Show Sugar Lump Info';
            case 2:
                return 'Show Clicks Info';
            case 3:
                return 'Show Golden Cookie Info';
            case 4:
                return 'Show Current Season Info';
            case 5:
                return 'Cycle Through All Info';
            case 6:
                return "Don't Show Any Info";
        }
    };

    DRP.getActivity = function () {
        let activity = {
            type: 0, // ActivityType.Playing
            details: `${DRP.nFormat(
                Game.cookies,
                DRP.config.COOKIES_LONG_SCALE
            )} cookies`,
            state: `${DRP.nFormat(
                Game.cookiesPs * (1 - Game.cpsSucked),
                DRP.config.COOKIES_LONG_SCALE
            )} per second`,
            assets: {
                large_image: 'icon',
                large_text: 'CookieClickerRPC by angelolz'
            }
        };

        const currentMode =
            DRP.config.SMALL_ICON_MODE == 5
                ? cycleIndex
                : DRP.config.SMALL_ICON_MODE;

        switch (currentMode) {
            case 0:
                activity.assets.small_image = 'legacy';
                activity.assets.small_text = `Prestige Lv. ${DRP.nFormat(
                    Game.prestige,
                    DRP.config.PRESTIGE_LONG_SCALE
                )} with ${Game.resets} ascends`;
                break;
            case 1:
                activity.assets.small_image =
                    Game.lumps === -1
                        ? 'normal'
                        : DRP.lumpType(Game.lumpCurrentType);
                activity.assets.small_text =
                    Game.lumps === -1
                        ? 'Not growing any sugar lumps'
                        : `${Game.lumps} sugar lumps | Growing a ${DRP.lumpType(
                              Game.lumpCurrentType
                          )} lump`;
                break;
            case 2:
                activity.assets.small_image = 'cursor';
                activity.assets.small_text = `${DRP.nFormat(
                    Game.cookieClicks
                )} clicks | ${DRP.nFormat(
                    Game.computedMouseCps
                )} cookies per click`;
                break;
            case 3:
                activity.assets.small_image = 'goldencookie';
                activity.assets.small_text = `${DRP.nFormat(
                    Game.goldenClicks
                )} GCs clicked | ${DRP.nFormat(
                    Game.missedGoldenClicks
                )} GCs missed`;
                break;
            case 4:
                if (Game.season !== '') {
                    activity.assets.small_image = Game.season;
                    activity.assets.small_text = `${DRP.getSeasonName(
                        Game.season
                    )} | ${DRP.getDrops(Game.season)}`;
                }
                break;
        }

        return activity;
    };

    DRP.startCycle = function () {
        if (DRP.cycleTask || DRP.config.SMALL_ICON_MODE != 5) return;

        cycleIndex = 0;
        DRP.cycleTask = setInterval(function () {
            cycleIndex = (cycleIndex + 1) % 5;
        }, CYCLE_DELAY);
    };

    DRP.stopCycle = function () {
        if (!DRP.cycleTask) return;

        clearInterval(DRP.cycleTask);
        DRP.cycleTask = null;
        cycleIndex = -1;
    };

    //INIT MOD
    if (CCSE.ConfirmGameVersion(DRP.name, DRP.version, DRP.gameVersion))
        Game.registerMod(DRP.id, DRP);
};

if (!DRP.isLoaded) {
    if (CCSE && CCSE.isLoaded) DRP.launch();
    else {
        if (!CCSE) var CCSE = {};
        if (!CCSE.postLoadHooks) CCSE.postLoadHooks = [];
        CCSE.postLoadHooks.push(DRP.launch);
    }
}

//websocket functions
function sendData() {
    if (DRP.config.SMALL_ICON_MODE == 5) DRP.startCycle();
    else DRP.stopCycle();

    if (!DRP.ws || DRP.ws.readyState !== WebSocket.OPEN) return;

    const payload = JSON.stringify({
        version: DRP.version,
        activity: DRP.getActivity()
    });
    const now = Date.now();

    // Cookie Clicker's check hook runs much more often than Discord needs.
    if (now - lastActivitySentAt < 1000 || payload === lastActivityPayload)
        return;

    DRP.ws.send(payload);
    lastActivityPayload = payload;
    lastActivitySentAt = now;
}

function lostConnection() {
    console.log(
        '[rich presence] Lost connection to websocket and reconnecting...'
    );
    DRP.wsCon = false;
    Game.Notify(
        'Lost connection with Rich Presence Server!',
        'Check to see if the app is open. Reconnecting...',
        [1, 7]
    );
    Game.removeHook('check', sendData);
    scheduleReconnect();
}

function scheduleReconnect() {
    if (reconnectTimer) return;

    reconnectTimer = setTimeout(function () {
        reconnectTimer = null;
        DRP.connectWebSocket();
    }, RECONNECT_DELAY);

    RECONNECT_DELAY = Math.min(RECONNECT_DELAY * 2, CYCLE_DELAY);
}
