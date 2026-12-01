import type { ReactNode } from 'react';

export const BarChart = ({ data, label }: { data: { label: string; value: number }[]; label: string }): ReactNode => {
    const maximum = Math.max(1, ...data.map((d) => Math.abs(d.value)));
    return (
        <figure className="ui-chart">
            <figcaption>{label}</figcaption>
            <table>
                <tbody>
                    {data.map((d) => (
                        <tr key={d.label}>
                            <th scope="row">{d.label}</th>
                            <td>
                                <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none">
                                    <rect width={(Math.abs(d.value) / maximum) * 100} height="10" />
                                </svg>
                            </td>
                            <td>{d.value}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </figure>
    );
};
