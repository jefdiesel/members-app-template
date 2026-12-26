#include "backend.h"

#include <cmath>

#include <QDir>
#include <QEventLoop>
#include <QFile>
#include <QFileInfo>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonValue>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QRandomGenerator>
#include <QRegularExpression>
#include <QSaveFile>
#include <QStandardPaths>
#include <QTimer>
#include <QUrl>

#ifndef APP_MODULE_NAME
#error "APP_MODULE_NAME comes from metadata.json through CMakeLists.txt"
#endif

namespace {

// The pinned LEZ testnet endpoint. It must equal NETWORK.rpc in qml/gate/network.mjs, and
// tests/run.mjs checks that it does. The view can't send a read anywhere else.
const char* const kRpcEndpoint = "https://testnet.lez.logos.co";

constexpr int kTimeoutMs = 20000;
// A block can carry several private transactions with their receipts.
constexpr qint64 kMaxReply = 16 * 1024 * 1024;
constexpr int kMaxKeys = 64;
constexpr int kMaxValue = 64 * 1024;

QString compact(const QJsonObject& value)
{
    return QString::fromUtf8(QJsonDocument(value).toJson(QJsonDocument::Compact));
}

QString failure(const QString& why)
{
    return compact({{"error", why}});
}

bool isAccountId(const QJsonValue& value)
{
    static const QRegularExpression base58(QStringLiteral("^[1-9A-HJ-NP-Za-km-z]{32,44}$"));
    return value.isString() && base58.match(value.toString()).hasMatch();
}

/// The params qml/gate/verify.mjs sends with each of the three reads; anything else is refused.
QString paramsProblem(const QString& method, const QJsonArray& params)
{
    if (method == QLatin1String("getAccountView")) {
        if (params.size() != 1 || !params.at(0).isObject())
            return QStringLiteral("getAccountView takes one {account_id, program_account_id}");
        const QJsonObject p = params.at(0).toObject();
        if (p.size() != 2 || !isAccountId(p.value("account_id")) || !isAccountId(p.value("program_account_id")))
            return QStringLiteral("getAccountView takes one {account_id, program_account_id}");
        return {};
    }
    if (method == QLatin1String("getLastBlockId"))
        return params.isEmpty() ? QString() : QStringLiteral("getLastBlockId takes no params");
    if (method == QLatin1String("getBlock")) {
        if (params.size() != 1 || !params.at(0).isDouble())
            return QStringLiteral("getBlock takes one block id");
        const double id = params.at(0).toDouble();
        if (id < 0 || id > 9007199254740991.0 || id != std::floor(id))
            return QStringLiteral("getBlock takes one block id");
        return {};
    }
    return QStringLiteral("only getAccountView, getLastBlockId and getBlock are sent");
}

} // namespace

QString MyClubUiBackend::rpc(QString method, QString paramsJson)
{
    QJsonParseError parseError{};
    const QJsonDocument given = QJsonDocument::fromJson(paramsJson.toUtf8(), &parseError);
    if (parseError.error != QJsonParseError::NoError || !given.isArray())
        return failure(QStringLiteral("params must be a JSON list"));
    const QJsonArray params = given.array();
    const QString problem = paramsProblem(method, params);
    if (!problem.isEmpty())
        return failure(problem);

    if (!m_net)
        m_net = new QNetworkAccessManager(this);
    QNetworkRequest request(QUrl(QString::fromLatin1(kRpcEndpoint)));
    request.setHeader(QNetworkRequest::ContentTypeHeader, QStringLiteral("application/json"));
    request.setAttribute(QNetworkRequest::RedirectPolicyAttribute, QNetworkRequest::ManualRedirectPolicy);
    request.setMaximumRedirectsAllowed(0);
    const QJsonObject call{{"jsonrpc", "2.0"}, {"id", 1}, {"method", method}, {"params", params}};
    QNetworkReply* reply = m_net->post(request, QJsonDocument(call).toJson(QJsonDocument::Compact));

    bool tooLarge = false;
    QEventLoop wait;
    QTimer timer;
    timer.setSingleShot(true);
    QObject::connect(&timer, &QTimer::timeout, &wait, &QEventLoop::quit);
    QObject::connect(reply, &QNetworkReply::finished, &wait, &QEventLoop::quit);
    QObject::connect(reply, &QNetworkReply::downloadProgress, &wait, [&](qint64 received, qint64) {
        if (received > kMaxReply) {
            tooLarge = true;
            reply->abort();
        }
    });
    timer.start(kTimeoutMs);
    wait.exec();

    QString result;
    if (!reply->isFinished()) {
        reply->abort();
        result = failure(QStringLiteral("the network didn't answer within 20 seconds"));
    } else if (tooLarge) {
        result = failure(QStringLiteral("the network's answer was too large"));
    } else if (reply->error() != QNetworkReply::NoError) {
        result = failure(reply->errorString().left(300));
    } else {
        const QJsonDocument answer = QJsonDocument::fromJson(reply->readAll());
        if (!answer.isObject()) {
            result = failure(QStringLiteral("the network's answer couldn't be read"));
        } else {
            const QJsonObject o = answer.object();
            const QJsonValue error = o.value("error");
            if (!error.isUndefined() && !error.isNull()) {
                QString why = error.isObject() ? error.toObject().value("message").toString() : error.toString();
                if (why.isEmpty())
                    why = QStringLiteral("the network refused the read");
                result = failure(why.left(300));
            } else if (!o.contains("result")) {
                result = failure(QStringLiteral("the network's answer has no result"));
            } else {
                result = compact({{"result", o.value("result")}});
            }
        }
    }
    reply->deleteLater();
    return result;
}

QString MyClubUiBackend::nonce()
{
    quint32 words[8];
    QRandomGenerator::system()->fillRange(words);
    const QByteArray bytes(reinterpret_cast<const char*>(words), sizeof(words));
    return QString::fromLatin1(bytes.toHex());
}

QString MyClubUiBackend::storePath() const
{
    const QString base = QStandardPaths::writableLocation(QStandardPaths::GenericDataLocation);
    return base + QStringLiteral("/Logos/members-apps/" APP_MODULE_NAME "/kept.json");
}

QJsonObject MyClubUiBackend::readStore() const
{
    QFile file(storePath());
    if (!file.open(QIODevice::ReadOnly))
        return {};
    const QJsonDocument doc = QJsonDocument::fromJson(file.read(qint64(kMaxKeys) * (kMaxValue + 256) * 2));
    return doc.isObject() ? doc.object() : QJsonObject{};
}

QString MyClubUiBackend::keep(QString key, QString value)
{
    static const QRegularExpression keyRule(QStringLiteral("^[A-Za-z0-9._/-]{1,200}$"));
    if (!keyRule.match(key).hasMatch())
        return failure(QStringLiteral("a key is 1 to 200 letters, digits, dots, dashes, underscores or slashes"));
    if (value.size() > kMaxValue)
        return failure(QStringLiteral("the text is too long to keep"));

    QJsonObject store = readStore();
    if (value.isEmpty()) {
        store.remove(key);
    } else {
        if (!store.contains(key) && store.size() >= kMaxKeys)
            return failure(QStringLiteral("too many saved items"));
        store.insert(key, value);
    }

    const QString path = storePath();
    if (!QDir().mkpath(QFileInfo(path).absolutePath()))
        return failure(QStringLiteral("couldn't make the folder for saved text"));
    QSaveFile file(path);
    if (!file.open(QIODevice::WriteOnly))
        return failure(QStringLiteral("couldn't save"));
    file.write(QJsonDocument(store).toJson(QJsonDocument::Compact));
    if (!file.commit())
        return failure(QStringLiteral("couldn't save"));
    QFile::setPermissions(path, QFileDevice::ReadOwner | QFileDevice::WriteOwner);
    return compact({{"ok", true}});
}

QString MyClubUiBackend::recall(QString key)
{
    return readStore().value(key).toString();
}
